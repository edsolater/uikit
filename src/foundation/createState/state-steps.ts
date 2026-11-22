/**
 * 执行本次读取选定的更新，复用已完成步骤，并等待异步结果。
 */
import {
  createReaction,
  createRoot,
  createSignal,
  onCleanup,
  getObserver,
  isDisposed,
  NotReadyError,
  runWithOwner,
  untrack,
  type Accessor,
  type Owner,
} from 'solid-js'
import { isPromiseLike, readPromise } from './promise-like'
import { getCompletionReader } from './state-source'
import { isState, type State } from './core'

/** 为执行中的步骤登记依赖，嵌套结束后恢复外层。 */
let collecting: { observer: ReturnType<typeof getObserver>; states: Set<State> } | undefined

/**
 * 登记当前执行读取的 State。
 */
export function collectState(state: State): boolean {
  if (!collecting || collecting.observer !== getObserver()) return false
  collecting.states.add(state)
  return true
}

/**
 * 收集本次执行读取的 State；退出时恢复外层登记，失败时也交付已发现的依赖。
 */
export function collectDependencies<T>(run: () => T, receive: (states: State[]) => void): T {
  /** 本次执行发现的上游。 */
  const states = new Set<State>()
  /** 嵌套结束后恢复的登记位置。 */
  const parent = collecting
  collecting = { observer: getObserver(), states }
  try {
    return run()
  } finally {
    collecting = parent
    receive([...states])
  }
}

/**
 * 单次登记的 dispatch 工作；Step 列表只列工作，不保存 State 的当前值。
 *
 * 普通 run(previous) 在读取时执行，返回值或错误保存在 outcome。
 * 每次登记最多执行一次；未读就被覆盖时可以不执行。
 * 追踪 Step 由 readOutcome 续接原生 NotReady，等待期间可重试，成功后复用结果。
 * 返回的 Promise 或 State 未完成时，后续步骤等待它完成。
 *
 * StateSteps 消费本次选定的列表并保存进度，可推进同步完成的前缀，也可等待完整结果。
 * 已有 slice 继续原工作，后来的 set 不改变它选定的列表。
 *
 * @example
 * const steps = createStateSteps(
 *   [{ run: previous => previous + 1 }, { run: previous => previous * 2 }],
 *   1,
 *   { owner: null, progress() {} },
 * )
 * steps.read() // (1 + 1) * 2 = 4
 * steps.read() // 4，复用结果，不重复调用 run
 */
export type TodoDispatchStep = {
  /** 让依赖更新优先于旧结果的失效通知。 */
  dependency?: true

  /** 替换此前的工作。 */
  absolute?: true

  /** 续接原生等待，成功后复用步骤结果。 */
  readOutcome?: () => NonNullable<TodoDispatchStep['outcome']>

  /**
   * 根据前一步完成值执行本次更新。
   */
  run(previous: any): unknown

  /** 供重复读取复用的结果或原始错误。 */
  outcome?: {
    /** 函数返回的原始值，可能仍需等待。 */
    value: unknown
  } | {
    /** 供后续读取原样抛出的错误。 */
    error: unknown
  }

  /** 读取返回 State 的本次结果，等待期间保持同一读端。 */
  readCompletion?: Accessor<unknown>
}

/**
 * 本次读取选定的待办及执行进度；执行公约见 {@link TodoDispatchStep}。
 */
export type StateSteps = {
  /** 取得完整结果，未就绪时交给 Solid 等待。 */
  read: Accessor<unknown>

  /**
   * 执行当前可完成的步骤，遇到异步等待即停。
   */
  advanceUntilPending(): void

  /** 是否已完成全部步骤。 */
  readonly finished: boolean
}

/**
 * Steps 的作用域、前置工作和完成通知。
 */
type StateStepsOptions = {
  /** 执行步骤时沿用的创建作用域。 */
  owner: Owner | null

  /** 提供本段起始值的前置工作。 */
  previous?: StateSteps

  /**
   * 报告每步的完成值及原始返回值。
   */
  progress(steps: StateSteps, value: unknown, stepResult: unknown): void
}

/**
 * 从 Step 列表和起始值创建可推进、可等待的 Steps；执行公约见 {@link TodoDispatchStep}。
 */
export function createStateSteps(
  dispatchSteps: TodoDispatchStep[],
  start: unknown,
  options: StateStepsOptions,
): StateSteps {
  /** 提供起始值的前置工作。 */
  let previous = options.previous

  /** 定位下一个待完成步骤。 */
  let cursor = 0

  /** 供下一步更新使用的完成值。 */
  let value = start

  /** 是否已取得执行起点。 */
  let started = false

  /** 是否已完成全部步骤。 */
  let finished = false

  /** 供同步读取原样抛出的业务错误。 */
  let failure: {
    /** 本次失败的原始错误。 */
    error: unknown
  } | undefined

  /**
   * 按序执行待办并返回最后的完成值。
   */
  function advance(): unknown {
    if (!started) {
      value = previous ? previous.read() : start
      previous = undefined
      start = undefined
      started = true
    }
    while (cursor < dispatchSteps.length) {
      /** 当前待处理的步骤。 */
      const step = dispatchSteps[cursor]

      if (!step.outcome) {
        try {
          step.outcome = step.readOutcome ? step.readOutcome() : {
            value: untrack(() =>
              runWithOwner(
                options.owner && !isDisposed(options.owner)
                  ? options.owner
                  : null,
                () => step.run(value),
              ),
            ),
          }
        } catch (error) {
          /** 是否仍在续接原生异步读取。 */
          const isWaitingForNativeRead = step.readOutcome && error instanceof NotReadyError

          if (isWaitingForNativeRead) throw error
          step.outcome = { error }
        }
      }
      if ('error' in step.outcome) {
        failure = step.outcome
        throw failure.error
      }

      /** 供读取或等待的步骤结果。 */
      const stepResult = step.outcome.value

      try {
        if (isState(stepResult)) {
          step.readCompletion ??= stepResult[getCompletionReader]()
          value = step.readCompletion
            ? step.readCompletion()
            : stepResult._read()
        } else if (isPromiseLike(stepResult)) {
          /** 等待完成的 Promise。 */
          const pending = stepResult
          value = getObserver()
            ? readPromise(pending)
            : runWithOwner(null, () => readPromise(pending))
        } else value = stepResult
      } catch (error) {
        if (!(error instanceof NotReadyError)) failure = { error }
        throw error
      }
      cursor++
      options.progress(steps, value, stepResult)
    }
    if (!finished) {
      finished = true
      dispatchSteps.length = 0
      cursor = 0
    }
    return value
  }

  /** 供 Solid 按需读取完整结果。 */
  const read = runWithOwner(
    null,
    () => createSignal(() => advance(), { lazy: true })[0],
  )

  /** 供宿主读取结果和完成状态。 */
  const steps: StateSteps = {
    /** 按需读取完整结果。 */
    read,

    /**
     * 判断是否已完成全部步骤。
     */
    get finished() {
      return finished
    },

    /**
     * 执行至完成或首次异步等待，业务错误原样抛出。
     */
    advanceUntilPending() {
      try {
        advance()
      } catch (error) {
        if (failure) throw failure.error
        if (!(error instanceof NotReadyError)) throw error
      }
    },
  }
  return steps
}

/**
 * 创建按需执行的追踪步骤；失效时重新登记，成功结果只求值一次，异步恢复沿用本次工作。
 */
export function createTrackedStepFactory(
  run: () => unknown,
  owner: Owner | null,
  invalidate: () => void,
  resume: () => void,
  wait: Accessor<unknown>,
  dependOn: (states: State[], result: unknown) => void,
): () => TodoDispatchStep {
  /** 保存本次结果和原生等待状态。 */
  type Execution = {
    /** 供步骤复用的结果或原始错误。 */
    outcome?: TodoDispatchStep['outcome']

    /** 是否正在等待原生读取。 */
    waiting: boolean

    /** 避免把本次恢复误作下一轮更新。 */
    resumed: boolean
  }
  /** 当前等待读取的执行。 */
  let execution: Execution | undefined
  /** 释放旧执行的原生作用域。 */
  let dispose: (() => void) | undefined
  if (owner) onCleanup(() => dispose?.())
  return () => {
    execution = undefined
    return {
      absolute: true,
      run,
      readOutcome() {
        if (!execution) {
          dispose?.()
          /** 本次执行共享的结果。 */
          const current: Execution = execution = { waiting: false, resumed: false }
          runWithOwner(owner, () => createRoot(stop => {
            dispose = stop
            /** 登记依赖失效，续接本次异步结果。 */
            const track = createReaction({
              effect: () => {
                if (current.resumed) current.resumed = false
                else invalidate()
              },
              error: error => { current.outcome = { error }; resume() },
            })
            track(() => {
              /** 是否已有无需继续等待的执行结果。 */
              const hasReusableOutcome = current.outcome && !current.waiting

              if (hasReusableOutcome) return
              /** 是否正在续接原生等待。 */
              const retrying = current.waiting
              collectDependencies(() => {
                try {
                  current.outcome = { value: run() }
                  current.resumed = retrying
                } catch (error) {
                  current.outcome = { error }
                  if (error instanceof NotReadyError) {
                    current.waiting = true
                    throw error
                  }
                }
              }, states => {
                /** 向依赖订阅交付本次成功返回值，失败或等待时不交付值。 */
                dependOn(states, current.outcome && 'value' in current.outcome ? current.outcome.value : undefined)
              })
              current.waiting = false
              if (retrying) resume()
            })
          }))
        }
        if (execution.waiting) wait()
        if (execution.outcome && 'error' in execution.outcome) throw execution.outcome.error
        return execution.outcome!
      },
    }
  }
}

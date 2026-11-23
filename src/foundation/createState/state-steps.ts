/**
 * 管理本次读取所接管的一批 TodoStep。
 *
 * 顺序推进这批步骤，保存进度并等待异步结果。
 *
 * 让重复读取复用完成计算，让旧切片继续原工作。
 */
import {
  createSignal,
  getObserver,
  isDisposed,
  NotReadyError,
  runWithOwner,
  untrack,
  type Accessor,
  type Owner,
} from 'solid-js'
import { isState } from './core'
import { isPromiseLike, readPromise } from './promise-like'

/**
 * Dispatch 是 set 收到的原始值或相对更新函数；TodoStep 是包装后的单步执行记录。
 * queuedTodoSteps 保存尚未被读取接管的 TodoStep；直接值可以立即覆盖当前值，不一定排队。
 * 尚未接管不等于尚未执行：登记中的 Promise 可以已经开始运行。
 *
 * 普通 run(previous) 在读取时执行，返回值或错误保存在 outcome。
 * 每次登记最多执行一次；未读就被覆盖时可以不执行。
 * 追踪 Step 由 readOutcome 续接原生 NotReady，等待期间可重试，成功后复用结果。
 * 返回的 Promise 或 State 未完成时，后续步骤等待它完成。
 *
 * TodoStepsManager 只管理本次读取接管的这一批 TodoStep，保存进度、异步等待与结果。
 * 接管列表及绝对覆盖、相对衔接由 {@link createTodoStepsManager} 负责，不执行业务函数。
 * 坍缩形成当时步骤的完整产物，包含未完成的 Promise 与后续步骤。
 * val 读取同步完成部分，slice 等待完整产物；后续 set 不改变已交出的产物。
 *
 * @example
 * const manager = createTodoStepsManager(
 *   [{ run: previous => previous + 1 }, { run: previous => previous * 2 }],
 *   1,
 *   { owner: null, progress() {} },
 * )
 * manager?.read() // (1 + 1) * 2 = 4
 * manager?.read() // 4，复用结果，不重复调用 run
 */
export type TodoStep = {
  /** 让依赖更新优先于旧结果的失效通知。 */
  dependency?: true

  /** 替换此前的工作。 */
  absolute?: true

  /** 续接原生等待，成功后复用步骤结果。 */
  readOutcome?: () => NonNullable<TodoStep['outcome']>

  /**
   * 根据前一步完成值执行本次更新。
   */
  run(previous: any): unknown

  /** 供重复读取复用的结果或原始错误。 */
  outcome?:
    | {
        /** 函数返回的原始值，可能仍需等待。 */
        value: unknown
      }
    | {
        /** 供后续读取原样抛出的错误。 */
        error: unknown
      }

  /** 读取返回 State 的本次结果，等待期间保持同一读端。 */
  readCompletion?: Accessor<unknown>
}

/**
 * 管理同一批 TodoStep 的执行对象，保存进度、异步等待与结果；公约见 {@link TodoStep}。
 */
export type TodoStepsManager = {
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
 * TodoStepsManager 的作用域、前置工作和完成通知。
 */
type TodoStepsManagerOptions = {
  /** 执行步骤时沿用的创建作用域。 */
  owner: Owner | null

  /** 提供本段起始值的前置工作。 */
  previousManager?: TodoStepsManager

  /**
   * 报告每步的完成值及原始返回值。
   */
  progress(manager: TodoStepsManager, value: unknown, stepResult: unknown): void
}

/**
 * 接管并清空 TodoStep 列表；绝对更新另起工作，相对更新接续当前工作；不执行业务。
 * 返回创建后的执行记录；登记列表为空时返回当前工作。
 */
export function createTodoStepsManager(
  queuedTodoSteps: TodoStep[],
  start: unknown,
  options: TodoStepsManagerOptions,
): TodoStepsManager | undefined {
  if (!queuedTodoSteps.length) return options.previousManager

  /** 本次读取接管的登记，与后续新登记分离。 */
  const todoSteps = queuedTodoSteps.splice(0)

  /** 提供起始值的前置工作。 */
  let previousManager = todoSteps[0].absolute ? undefined : options.previousManager

  /** 定位下一个待完成步骤。 */
  let cursor = 0

  /** 供下一步更新使用的完成值。 */
  let value = start

  /** 是否已取得执行起点。 */
  let started = false

  /** 是否已完成全部步骤。 */
  let finished = false

  /** 供同步读取原样抛出的业务错误。 */
  let failure:
    | {
        /** 本次失败的原始错误。 */
        error: unknown
      }
    | undefined

  /**
   * 按序执行待办并返回最后的完成值。
   */
  function advance(): unknown {
    if (!started) {
      value = previousManager ? previousManager.read() : start
      previousManager = undefined
      start = undefined
      started = true
    }
    while (cursor < todoSteps.length) {
      /** 当前待处理的步骤。 */
      const step = todoSteps[cursor]

      if (!step.outcome) {
        try {
          step.outcome = step.readOutcome
            ? step.readOutcome()
            : {
                value: untrack(() =>
                  runWithOwner(options.owner && !isDisposed(options.owner) ? options.owner : null, () =>
                    step.run(value),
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
          step.readCompletion ??= stepResult._getCompletionReader()
          value = step.readCompletion ? step.readCompletion() : stepResult._read()
        } else if (isPromiseLike(stepResult)) {
          /** 等待完成的 Promise。 */
          const pending = stepResult
          value = getObserver() ? readPromise(pending) : runWithOwner(null, () => readPromise(pending))
        } else value = stepResult
      } catch (error) {
        if (!(error instanceof NotReadyError)) failure = { error }
        throw error
      }
      cursor++
      options.progress(manager, value, stepResult)
    }
    if (!finished) {
      finished = true
      todoSteps.length = 0
      cursor = 0
    }
    return value
  }

  /** 供 Solid 按需读取完整结果。 */
  const read = runWithOwner(null, () => createSignal(() => advance(), { lazy: true })[0])

  /** 供宿主读取结果和完成状态。 */
  const manager: TodoStepsManager = {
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
  return manager
}

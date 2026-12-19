/**
 * 按顺序执行一批更新。遇到异步步骤先保存进度，之后从原处继续，旧切片仍能读取本批结果。
 */
import {
  createSignal,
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
 * TodoStep 记录一步更新。set 收到的新值或更新函数叫 Dispatch。
 * queuedTodoSteps 里是等待读取的步骤。直接写值可以立即覆盖，不必排队。
 * 还没读时，队列里的 Promise 也可能已经开始运行。
 *
 * 普通 run(previous) 在读取时执行，返回值或错误保存在 outcome。
 * 每次登记最多执行一次；未读就被覆盖时可以不执行。
 * 需要追踪依赖的步骤遇到 NotReady 时，可用 readOutcome 重试，成功后复用结果。
 * 返回的 Promise 或 State 未完成时，后续步骤等待它完成。
 */
export type TodoStep = {
  /** 替换此前的工作。 */
  absolute?: true

  /**
   * 读取本步同步完成的部分，与完整读取共享结果。
   * @returns 同步读取的结果
   */
  readCurrent?: () => NonNullable<TodoStep['outcome']>

  /**
   * 续接原生等待，成功后复用步骤结果。
   * @returns 等待完成后的步骤结果
   */
  readOutcome?: () => NonNullable<TodoStep['outcome']>

  /** 供重复读取复用的结果或原始错误。 */
  outcome?:
    | {
        /** 函数返回的原始值，可能仍需等待。 */
        value: unknown

        /** 返回 State 时选定的那批更新及其读取入口。 */
        product?: StateProduct

        /** Promise 已解析的同一份完成结果。 */
        completed?: CompletedResult
      }
    | {
        /** 供后续读取原样抛出的错误。 */
        error: unknown
      }
} & (
  | {
      /**
       * 读取时按前值计算。
       * @param previous - 上一步的结果
       * @returns 本步算出的值
       */
      run(previous: any): unknown
    }
  | {
      /** 直接写入的值，由本步持有请求及其完成结果。 */
      outcome: { value: unknown; completed?: CompletedResult }
    }
)

/** 一步算完后的结果对象。按引用区分不同次计算。 */
export type CompletedResult = {
  /** 此次计算已经完成的值。 */
  value: unknown
}

/** 同一批更新的两种读法，先取已完成的部分，或等全部完成。 */
export type StateProduct = {
  /**
   * 读取已完成部分，尚无完成值时传播 NotReady。
   * @param prefixOnly - 是否只读已完成的部分
   * @returns 当前可用的完成结果
   */
  readCurrent: (prefixOnly?: true) => CompletedResult

  /**
   * 等待本次全部步骤完成。
   */
  read: Accessor<CompletedResult>

  /** 是否已经完成本次全部步骤。 */
  readonly finished: boolean
}

/**
 * 一批更新的执行进度和读取入口。单步约定见 {@link TodoStep}。
 */
export type TodoStepsManager = StateProduct & {
  /** 本批更新仍依赖的上一批更新。 */
  readonly previous?: TodoStepsManager

  /**
   * 取最后一步算出的结果。即使 State 沿用旧值，后续更新也按实际结果算。
   * @param prefixOnly - 是否只读已完成的部分
   * @returns 最后一步实际算出的结果
   */
  readExecutionResult: (prefixOnly?: true) => CompletedResult

}

/**
 * TodoStepsManager 的作用域、前置工作和完成通知。
 */
type TodoStepsManagerOptions = {
  /** 执行步骤时沿用的创建作用域。 */
  owner: Owner | null

  /** 上一批更新（本批从它的结果接着算）。 */
  previousManager?: TodoStepsManager

  /**
   * 全部步骤完成后释放宿主持有的工作引用。
   * @param manager - 已完成的这批更新
   */
  completed?(manager: TodoStepsManager): void

  /**
   * 提交这一步的结果，返回 State 最终采用的结果。
   * @param manager - 当前批次
   * @param result - 本步算出的结果
   * @returns State 接受的结果
   */
  acceptResult(manager: TodoStepsManager, result: CompletedResult): CompletedResult
}

/**
 * 从当前批次往前查，看看是否仍依赖指定批次。
 * @param current - 从这一批开始往前查
 * @param prefix - 要找的那一批
 * @returns 找到就返回 true，当前批次也算
 */
export function includesTodoStepsManager(current: TodoStepsManager | undefined, prefix: TodoStepsManager) {
  while (current && current !== prefix) current = current.previous
  return current === prefix
}

/**
 * 按顺序处理一批更新。直接写值时替换旧结果，按旧值更新时接着上一批算。
 *
 * @example
 * // options 让宿主接受每一步的结果
 * const manager = createTodoStepsManager([{ run: n => n + 1 }], { value: 2 }, options)
 * manager.read().value // 3
 * @param todoSteps - 指定执行顺序（至少一步）
 * @param start - 这批更新开始前已有的结果
 * @param arg3 - 指定作用域和上一批更新，接收每步结果和整批完成通知
 * @returns 管理器，可读取当前值或等整批完成
 */
export function createTodoStepsManager(
  todoSteps: TodoStep[],
  start: CompletedResult | undefined,
  { owner, previousManager, acceptResult, completed }: TodoStepsManagerOptions,
): TodoStepsManager {
  /** 决定本批步骤如何接续前值的首步。 */
  const firstStep = todoSteps[0]

  /** 请求完成后是否可以跳过上一批更新。 */
  const replacesPrefix = !('run' in firstStep)

  /** 第一步是否要用旧值计算（计算时不收集依赖）。 */
  const startsWithRelativeUpdate = !replacesPrefix && !firstStep.absolute

  /** 绝对更新不依赖上一批的结果。 */
  if (firstStep.absolute) previousManager = undefined

  /** 下一步的下标。 */
  let cursor = 0

  /** 目前生效的结果（值相等时可能沿用旧值）。 */
  let acceptedResult = start

  /** 上一步算出的结果，用来更新 State 和计算下一步。 */
  let lastStepResult: CompletedResult | undefined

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
   * 同一结果只通知宿主一次，同时记住宿主实际采用的值。
   * @param input - 本步实际产生的完成值
   */
  function acceptStepResult(input: CompletedResult) {
    if (input === lastStepResult) return
    lastStepResult = input
    acceptedResult = acceptResult(manager, input)
  }

  /**
   * 取出这一步的值。返回 State 时，两种读取方式都用同一批更新。
   * @param outcome - 本步原始结果或异常
   * @param phase - 取当前可用值，或等这步全部完成
   * @returns 本步完成的结果，失败时抛出原错误
   * @example
   * readStepResult(outcome, 'current') // 只取当前可用的结果
   */
  function readStepResult(outcome: NonNullable<TodoStep['outcome']>, phase: 'current' | 'complete'): CompletedResult {
    if ('error' in outcome) throw outcome.error
    if (outcome.completed) return outcome.completed
    if (isState(outcome.value)) {
      outcome.product ??= outcome.value._getReadProduct()
      return phase === 'current' ? outcome.product.readCurrent() : outcome.product.read()
    }
    if (isPromiseLike(outcome.value)) {
      /** 请求完成后的结果。 */
      const value = readPromise(outcome.value)
      return outcome.completed ??= { value }
    }
    return outcome
  }

  /**
   * 缓存这一步的结果或错误。追踪读取遇到 NotReady 时，等就绪再试。
   * @param step - 当前待办
   * @param previous - 上一步的结果（用来算新值）
   * @returns 本步求值结果或异常
   * @example
   * const step = { run: (n: number) => n + 1 }
   * readStepOutcome(step, { value: 2 }) // { value: 3 }
   * readStepOutcome(step, { value: 9 }) // 仍是 { value: 3 }，同一步只算一次
   */
  function readStepOutcome(step: TodoStep, previous: CompletedResult | undefined): NonNullable<TodoStep['outcome']> {
    if (!('run' in step)) return step.outcome
    if (step.outcome) return step.outcome
    try {
      step.outcome = step.readOutcome
        ? step.readOutcome()
        : {
            value: untrack(() =>
              runWithOwner(owner && !isDisposed(owner) ? owner : null, () => step.run(previous?.value)),
            ),
          }
    } catch (error) {
      if (step.readOutcome && error instanceof NotReadyError) throw error
      step.outcome = { error }
    }
    return step.outcome
  }

  /**
   * 先提交可用的中间值，再读取最终结果。最终结果未就绪时抛出等待信号，失败时立即抛出错误。
   * @param step - 游标指向的步骤
   * @example
   * // 当前值 2 已就绪，最终结果还在等待。
   * acceptStep(step) // 宿主先接收 2，再向调用方抛出等待信号
   */
  function acceptStep(step: TodoStep) {
    if (step.readCurrent && !step.outcome) {
      try {
        acceptStepResult(readStepResult(step.readCurrent(), 'current'))
      } catch (error) {
        if (!(error instanceof NotReadyError)) throw error
      }
    }

    /** 这一步的原始结果或错误。 */
    const outcome = readStepOutcome(step, lastStepResult ?? acceptedResult)
    if ('error' in outcome) {
      failure = outcome
      throw failure.error
    }

    try {
      acceptStepResult(readStepResult(outcome, 'complete'))
    } catch (error) {
      if (!(error instanceof NotReadyError)) failure = { error }
      throw error
    }
  }

  /**
   * 从上次停下的位置继续执行，直到全部完成或遇到等待。
   * @param prefixOnly - 只取上一批当前能算出的结果，不启动持续观察
   * @returns 宿主最后接受的结果。还需等待时抛出等待信号
   * @example
   * // 从 2 开始，队列依次执行加 1、乘 3，宿主接受每次结果。
   * advance().value // 9
   */
  function advance(prefixOnly?: true): CompletedResult {
    if (!started) {
      if (previousManager && !replacesPrefix) {
        acceptedResult = previousManager.readExecutionResult(prefixOnly)
        previousManager = undefined
      }
      start = undefined
      started = true
    }
    while (cursor < todoSteps.length) {
      /** 当前待处理的步骤。 */
      const step = todoSteps[cursor]

      acceptStep(step)
      if (replacesPrefix) previousManager = undefined
      cursor++
    }
    if (!finished) {
      finished = true
      todoSteps.length = 0
      cursor = 0
      completed?.(manager)
    }
    return acceptedResult!
  }

  /** 追踪依赖和异步恢复时共用的 Solid 读取函数。 */
  let completeRead: Accessor<CompletedResult> | undefined

  /**
   * 读取整批结果。按旧值更新时先直接算，遇到等待再交给 Solid 继续。
   * @returns 最终结果（所有步骤完成后）
   * @example
   * read() // 整批更新完成后取得最终结果
   */
  function read() {
    if (completeRead) return completeRead()
    if (startsWithRelativeUpdate) {
      try {
        return untrack(advance)
      } catch (error) {
        if (!(error instanceof NotReadyError)) throw error
      }
    }
    completeRead = runWithOwner(owner, () => createSignal(() => advance())[0])
    return completeRead()
  }

  /** 本批更新的结果和进度查询入口。 */
  const manager: TodoStepsManager = {
    get previous() { return previousManager },
    // 取最后一步算出的值。即使 State 沿用旧值，下一步也用这个值算
    readExecutionResult(prefixOnly) {
      if (prefixOnly) advance(true)
      else read()
      return (lastStepResult ?? acceptedResult)!
    },

    // 读取当前能用的值。新结果还在等待时，保留已有值
    readCurrent(prefixOnly) {
      try {
        // 只取上一批已算出的部分，避免被覆盖后还在监听。
        return prefixOnly ? advance(true) : read()
      } catch (error) {
        if (failure) throw failure.error
        if (!(error instanceof NotReadyError)) throw error
        if (previousManager) return previousManager.readCurrent(replacesPrefix ? true : prefixOnly)
        if (acceptedResult) return acceptedResult
        throw error
      }
    },

    /** 按需读取完整结果。 */
    read,

    /**
     * 检查整批更新进度。
     * @returns 全部步骤完成时为 true
     */
    get finished() {
      return finished
    },

  }
  // 原生请求已启动。它可自行完成这一步，后续相对步骤仍等待读取。
  if (replacesPrefix && firstStep.outcome.value instanceof Promise)
    firstStep.outcome.value.then(
    // 保存第一步的完成值并继续后续步骤
    value => {
      firstStep.outcome = { value }
      advance()
    }, () => { /* 读取时交付原始错误。 */ })
  return manager
}

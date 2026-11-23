/**
 * 管理本次读取所接管的一批 TodoStep。
 *
 * 顺序推进这批步骤，保存进度并等待异步结果。
 *
 * 让重复读取复用完成计算，让旧切片继续原工作。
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
 * Dispatch 是 set 收到的原始值或相对更新函数；TodoStep 是包装后的单步执行记录。
 * queuedTodoSteps 保存尚未被读取接管的 TodoStep；直接值可以立即覆盖当前值，不一定排队。
 * 尚未接管不等于尚未执行：登记中的 Promise 可以已经开始运行。
 *
 * 普通 run(previous) 在读取时执行，返回值或错误保存在 outcome。
 * 每次登记最多执行一次；未读就被覆盖时可以不执行。
 * 追踪 Step 由 readOutcome 续接原生 NotReady，等待期间可重试，成功后复用结果。
 * 返回的 Promise 或 State 未完成时，后续步骤等待它完成。
 */
export type TodoStep = {
  /** 替换此前的工作。 */
  absolute?: true

  /**
   * 读取本步同步完成的部分，与完整读取共享结果。
   */
  readCurrent?: () => NonNullable<TodoStep['outcome']>

  /**
   * 续接原生等待，成功后复用步骤结果。
   */
  readOutcome?: () => NonNullable<TodoStep['outcome']>

  /** 供重复读取复用的结果或原始错误。 */
  outcome?:
    | {
        /** 函数返回的原始值，可能仍需等待。 */
        value: unknown

        /** 原始 State 返回值所选的产物。 */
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
      /** 读取时按前值计算。 */
      run(previous: any): unknown
    }
  | {
      /** 直接写入的值，由本步持有请求及其完成结果。 */
      outcome: { value: unknown; completed?: CompletedResult }
    }
)

/** 一个成功步骤交付的完成值，引用代表这次产物。 */
export type CompletedResult = {
  /** 此次计算已经完成的值。 */
  value: unknown
}

/** 一次读取选定的同步前缀与完整产物。 */
export type StateProduct = {
  /**
   * 读取已完成部分，尚无完成值时传播 NotReady。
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
 * 管理本次读取接管的步骤，保存同步前缀与完整产物；步骤公约见 {@link TodoStep}。
 */
export type TodoStepsManager = StateProduct & {
  /** 本次工作仍可消费的前一段历史。 */
  readonly previous?: TodoStepsManager

  /**
   * 取得实际末步结果，供后续相对步骤续接，不受发布相等规则改写。
   */
  readExecutionResult: (prefixOnly?: true) => CompletedResult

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
   * 全部步骤完成后释放宿主持有的工作引用。
   */
  completed?(manager: TodoStepsManager): void

  /**
   * 交付成功步骤，返回宿主按相等规则接受的产物。
   */
  acceptResult(manager: TodoStepsManager, result: CompletedResult): CompletedResult
}

/** 判断本批步骤是否仍依赖指定的前缀。 */
export function includesTodoStepsManager(current: TodoStepsManager | undefined, prefix: TodoStepsManager) {
  while (current && current !== prefix) current = current.previous
  return current === prefix
}

/**
 * 接管本次选定的非空步骤列表。绝对更新另起工作，相对更新接续前次工作。
 *
 * @example
 * const manager = createTodoStepsManager(
 *   [{ run: previous => previous + 1 }, { run: previous => previous * 2 }],
 *   { value: 1 },
 *   { owner: null, acceptResult(_manager, result) { return result } },
 * )
 * manager.read().value // (1 + 1) * 2 = 4
 * manager.read().value // 4，复用同一步骤的完成产物
 */
export function createTodoStepsManager(
  todoSteps: TodoStep[],
  start: CompletedResult | undefined,
  { owner, previousManager, acceptResult, completed }: TodoStepsManagerOptions,
): TodoStepsManager {
  /** 决定本批步骤如何接续前值的首步。 */
  const firstStep = todoSteps[0]

  /** 直接写入的请求完成时可放下旧前缀。 */
  const replacesPrefix = !('run' in firstStep)

  /** 相对更新按前值求值，自身不收集依赖。 */
  const startsWithRelativeUpdate = !replacesPrefix && !firstStep.absolute

  /** 提供起始值或请求等待期间的同步前缀。 */
  if (firstStep.absolute) previousManager = undefined

  /** 定位下一个待完成步骤。 */
  let cursor = 0

  /** 本 State 按相等规则接受的同步前缀。 */
  let acceptedResult = start

  /** 实际前步的成功产物，供发布和后续相对函数使用。 */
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
   * 同一输入只发布一次，保留宿主接受的当前值与最新步骤归属。
   */
  function acceptStepResult(input: CompletedResult) {
    if (input === lastStepResult) return
    lastStepResult = input
    acceptedResult = acceptResult(manager, input)
  }

  /**
   * 解开本次步骤的结果，State 两种读端共享已选产物。
   */
  function readStepResult(outcome: NonNullable<TodoStep['outcome']>, phase: 'current' | 'complete'): CompletedResult {
    if ('error' in outcome) throw outcome.error
    if (outcome.completed) return outcome.completed
    if (isState(outcome.value)) {
      outcome.product ??= outcome.value._getReadProduct()
      return phase === 'current' ? outcome.product.readCurrent() : outcome.product.read()
    }
    if (isPromiseLike(outcome.value)) {
      /** 同一请求解析后的成功产物。 */
      const value = readPromise(outcome.value)
      return outcome.completed ??= { value }
    }
    return outcome
  }

  /**
   * 保存单步原始结果或错误；追踪读取的 NotReady 留待续接。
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
   * 按序执行待办并返回最后的完成值。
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

      if (step.readCurrent && !step.outcome) {
        try {
          acceptStepResult(readStepResult(step.readCurrent(), 'current'))
        } catch (error) {
          if (!(error instanceof NotReadyError)) throw error
        }
      }

      /** 本步至多一次成功求值的原始结果。 */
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

  /** 供依赖追踪或异步恢复复用的 Solid 读端。 */
  let completeRead: Accessor<CompletedResult> | undefined

  /**
   * 读取这批步骤的完整结果。相对更新直接求值，遇到等待再由 Solid 续读。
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

  /** 供宿主读取结果和完成状态。 */
  const manager: TodoStepsManager = {
    get previous() { return previousManager },
    /**
     * 等到实际末步完成，保持相对更新的真实输入。
     */
    readExecutionResult(prefixOnly) {
      if (prefixOnly) advance(true)
      else read()
      return (lastStepResult ?? acceptedResult)!
    },

    /**
     * 取得同步前缀，不让 pending 抹掉已有完成值。
     */
    readCurrent(prefixOnly) {
      try {
        // 旧历史只提供此刻的前缀，不启动一个会在覆盖后继续执行的观察。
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
     * 判断是否已完成全部步骤。
     */
    get finished() {
      return finished
    },

  }
  // 原生请求已启动。它可自行完成这一步，后续相对步骤仍等待读取。
  if (replacesPrefix && firstStep.outcome.value instanceof Promise)
    firstStep.outcome.value.then(value => {
      firstStep.outcome = { value }
      advance()
    }, () => { /* 读取时交付原始错误。 */ })
  return manager
}

/**
 * State 的自动依赖追踪执行器。
 *
 * compute 提供固定依赖；没有 compute 时，在首次读取 sideEffect 时追踪其依赖。
 *
 * 原生观察只负责直接 signal 与 NotReady 恢复，不介入 State 之间的通知。
 */
import { type Subscription } from '@edsolater/fnkit'
import {
  createEffect,
  createRoot,
  getObserver,
  onCleanup,
  runWithOwner,
  untrack,
  NotReadyError,
  type Accessor,
  type Owner,
} from 'solid-js'
import { isState, onTodoStepsChanged, type State } from './core'
import type { TodoStep } from './state-steps'

/** 当前业务读取的直属依赖；切换观察者后不收集间接读取。 */
let currentDependencyCollection:
  | {
      /** 本次业务求值的原生观察者。 */
      observer: ReturnType<typeof getObserver>

      /** 本次实际读取的 State。 */
      states: Set<State>
    }
  | undefined

/**
 * 将当前 State 记入本次实际读取，不执行或订阅其值。
 */
export function collectStateDependency(state: State): boolean {
  if (!currentDependencyCollection || currentDependencyCollection.observer !== getObserver()) return false
  currentDependencyCollection.states.add(state)
  return true
}

/**
 * 执行业务函数而不登记 State 或原生依赖，结束后恢复外层追踪。
 */
export function untrackStateReads<T>(run: () => T): T {
  /** 本次调用结束后恢复的外层 State 读取语境。 */
  const parent = currentDependencyCollection
  currentDependencyCollection = undefined
  try {
    return untrack(run)
  } finally {
    currentDependencyCollection = parent
  }
}

/** 执行计算、追踪依赖与登记待办所需的宿主端口。 */
type AutoTrackRunnerOptions = {
  /** 供实际读取时消费的来源。 */
  sideEffect: unknown

  /** 构造时只执行一次的计算。 */
  compute?: Accessor<unknown>

  /** 来源执行所属的 Solid 作用域。 */
  owner: Owner | null

  /** 取得尚未被读取接管的 TodoStep 列表，不接入原生观察。 */
  getQueuedTodoSteps: Accessor<TodoStep[]>

  /** 等待本次原生读取取得进展。 */
  observeTodoSteps: Accessor<TodoStep[]>

  /**
   * 登记后续读取的单步记录，不立即计算。
   */
  registerTodoStep(todoStep: TodoStep): void

  /**
   * 通知已选工作取得异步进展。
   */
  notify(): void
}

/** 一次已选择的业务执行，成功结果与等待属于同一次工作。 */
type TrackedComputation = {
  /** 返回值阶段读取的 State。 */
  state?: State

  /** 本次实际读取的依赖。 */
  dependencies: Set<State>

  /** 当前依赖的同步通知订阅。 */
  subscriptions: Subscription[]

  /** 已成功返回的原始值或错误。 */
  outcome?: NonNullable<TodoStep['outcome']>

  /** 本次原生等待与追踪的清理入口。 */
  dispose?: () => void

  /** 成功来源返回 State 后的独立读取步骤。 */
  returnedTodoStep?: TodoStep
}

/**
 * 执行业务并收集本次直属 State，结束后恢复外层收集。
 */
function evaluate<T>(run: () => T, states: Set<State>): T {
  /** 嵌套读取结束后的外层语境。 */
  const parent = currentDependencyCollection
  currentDependencyCollection = { observer: getObserver(), states }
  try {
    return run()
  } finally {
    currentDependencyCollection = parent
  }
}

/**
 * 执行 compute，登记 sideEffect 的惰性执行，并追踪实际依赖。
 */
export function createAutoTrackRunner(options: AutoTrackRunnerOptions) {
  /** 构造期间确认的固定依赖，不随读取分支改变。 */
  const fixedDependencies = new Set<State>()

  /** 当前来源的实际执行。 */
  let sideEffectExecution: TrackedComputation | undefined

  /** 当前成功返回 State 的读取。 */
  let returnedExecution: TrackedComputation | undefined

  /** 构造计算的同一份结果，Promise 不重新创建。 */
  const computeResult = options.compute ? untrack(() => evaluate(options.compute!, fixedDependencies)) : undefined
  if (isState(options.sideEffect)) fixedDependencies.add(options.sideEffect)

  /** 固定依赖变化只登记来源工作。 */
  const fixedSubscriptions = [...fixedDependencies].map(state =>
    state[onTodoStepsChanged](() => options.registerTodoStep(createSideEffectTodoStep())),
  )
  if (options.owner)
    runWithOwner(options.owner, () =>
      onCleanup(() => fixedSubscriptions.forEach(subscription => subscription.unsubscribe())),
    )

  /**
   * 替换本次实际读取的订阅，已退出的动态分支不再触发。
   */
  function subscribeToDependencies(execution: TrackedComputation, invalidate: () => void) {
    execution.subscriptions.forEach(subscription => subscription.unsubscribe())
    execution.subscriptions = [...execution.dependencies]
      .filter(state => !fixedDependencies.has(state))
      .map(state => state[onTodoStepsChanged](invalidate))
  }

  /**
   * 根据失效的工作角色登记下一步，不重放已成功的业务函数。
   */
  function invalidateExecution(execution: TrackedComputation, isSideEffect: boolean) {
    if (isSideEffect && sideEffectExecution === execution) options.registerTodoStep(createSideEffectTodoStep())
    else if (!isSideEffect && returnedExecution === execution && !options.getQueuedTodoSteps()[0]?.dependency)
      options.registerTodoStep(createReturnedStateTodoStep(execution.state!))
  }

  /**
   * 首次或原生等待恢复时求值，成功后的原生重算只报告失效。
   */
  function evaluatePendingWork(execution: TrackedComputation, run: () => unknown, isSideEffect: boolean): boolean {
    /** 本次是否仍需首次求值或续接原生等待。 */
    const needsEvaluation =
      !execution.outcome || ('error' in execution.outcome && execution.outcome.error instanceof NotReadyError)
    if (!needsEvaluation) return false

    /** 是否续接上次被 NotReady 阻挡的读取。 */
    const resuming = Boolean(execution.outcome)
    execution.dependencies.clear()
    try {
      execution.outcome = { value: evaluate(run, execution.dependencies) }
    } catch (error) {
      execution.outcome = { error }
      if (error instanceof NotReadyError) throw error
    } finally {
      subscribeToDependencies(execution, () => invalidateExecution(execution, isSideEffect))
    }
    if (resuming) options.notify()
    return true
  }

  /**
   * 为实际读取创建原生执行步骤；成功结果复用，旧等待保留给旧切片。
   */
  function createTrackedTodoStep(run: () => unknown, execution: TrackedComputation, isSideEffect: boolean): TodoStep {
    /**
     * 实际消费时建立原生观察，作用域同时拥有依赖订阅。
     */
    function startNativeObservation() {
      if (isSideEffect) {
        if (
          sideEffectExecution?.outcome &&
          !('error' in sideEffectExecution.outcome && sideEffectExecution.outcome.error instanceof NotReadyError)
        )
          sideEffectExecution.dispose?.()
        sideEffectExecution = execution
        if (
          returnedExecution?.outcome &&
          !('error' in returnedExecution.outcome && returnedExecution.outcome.error instanceof NotReadyError)
        )
          returnedExecution.dispose?.()
        returnedExecution = undefined
      } else {
        if (returnedExecution?.outcome) returnedExecution.dispose?.()
        returnedExecution = execution
      }
      runWithOwner(options.owner, () =>
        createRoot(dispose => {
          execution.dispose = dispose
          onCleanup(() => execution.subscriptions.forEach(subscription => subscription.unsubscribe()))
          createEffect(
            () => evaluatePendingWork(execution, run, isSideEffect),
            {
              effect: didEvaluate => {
                if (!didEvaluate) invalidateExecution(execution, isSideEffect)
              },
              error: error => {
                execution.outcome = { error }
                options.notify()
              },
            },
            { defer: true },
          )
        }),
      )
    }
    return {
      absolute: true,
      run,
      readOutcome() {
        if (!execution.dispose) startNativeObservation()
        if (execution.outcome && 'error' in execution.outcome && execution.outcome.error instanceof NotReadyError)
          options.observeTodoSteps()
        /** 本次求值的结果或等待。 */
        const result = execution.outcome!
        if ('error' in result) throw result.error
        if (isSideEffect && isState(result.value)) {
          execution.returnedTodoStep ??= createReturnedStateTodoStep(result.value)
          return execution.returnedTodoStep.readOutcome!()
        }
        return result
      },
    }
  }

  /**
   * 登记来源的下一步求值，不立即执行。
   */
  function createSideEffectTodoStep(): TodoStep {
    /** 本次来源独占的依赖与结果。 */
    const execution: TrackedComputation = { dependencies: new Set(), subscriptions: [] }

    /** 优先覆盖旧返回值工作的来源步骤。 */
    const todoStep = createTrackedTodoStep(
      () => (typeof options.sideEffect === 'function' ? options.sideEffect() : options.sideEffect),
      execution,
      true,
    )
    todoStep.dependency = true
    return todoStep
  }

  /**
   * 跟随成功返回的 State，不重新执行来源函数。
   */
  function createReturnedStateTodoStep(state: State): TodoStep {
    /** 本次返回值读取的依赖与结果。 */
    const execution: TrackedComputation = { dependencies: new Set(), subscriptions: [], state }
    return createTrackedTodoStep(() => state._read(), execution, false)
  }

  return { computeResult, createSideEffectTodoStep, createReturnedStateTodoStep }
}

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
import { isState, type StateCore } from './core'
import type { TodoStep } from './state-steps'

/** 当前生效的依赖及其所属观察者。 */
let activeDependencies:
  | {
      /** 本次业务求值的原生观察者。 */
      observer: ReturnType<typeof getObserver>

      /** 本次实际读取的 State。 */
      states: Set<StateCore>
    }
  | undefined

/**
 * 将当前 State 记入本次实际读取，不执行或订阅其值。
 */
export function collectStateDependency(state: StateCore): boolean {
  if (!activeDependencies || activeDependencies.observer !== getObserver()) return false
  activeDependencies.states.add(state)
  return true
}

/**
 * 执行业务函数而不登记 State 或原生依赖，结束后恢复外层追踪。
 */
export function untrackStateReads<T>(run: () => T): T {
  /** 本次调用结束后恢复的外层 State 读取语境。 */
  const parent = activeDependencies
  activeDependencies = undefined
  try {
    return untrack(run)
  } finally {
    activeDependencies = parent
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

/** 本次执行的依赖追踪与结果，等待恢复时沿用同一份。 */
type Tracking = {
  /** 返回值阶段读取的 State。 */
  state?: StateCore

  /** 本次实际读取的依赖。 */
  dependencies: Set<StateCore>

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
function runWithTracking<T>(run: () => T, states: Set<StateCore>): T {
  /** 嵌套读取结束后的外层语境。 */
  const parent = activeDependencies
  activeDependencies = { observer: getObserver(), states }
  try {
    return run()
  } finally {
    activeDependencies = parent
  }
}

/**
 * 执行 compute，登记 sideEffect 的惰性执行，并追踪实际依赖。
 */
export function createAutoTrackRunner(options: AutoTrackRunnerOptions) {
  /** 构造期间确认的固定依赖，不随读取分支改变。 */
  const fixedDependencies = new Set<StateCore>()

  /** 当前来源的实际执行。 */
  let sideEffectTracking: Tracking | undefined

  /** 当前成功返回 State 的读取。 */
  let returnedStateTracking: Tracking | undefined

  /** 构造计算的同一份结果，Promise 不重新创建。 */
  const computeResult = options.compute ? untrack(() => runWithTracking(options.compute!, fixedDependencies)) : undefined
  if (isState(options.sideEffect)) fixedDependencies.add(options.sideEffect)

  /** 固定依赖变化只登记来源工作。 */
  const fixedSubscriptions = [...fixedDependencies].map(state =>
    state._onTodoStepsChanged(() => options.registerTodoStep(createSideEffectTodoStep())),
  )
  if (options.owner)
    runWithOwner(options.owner, () =>
      onCleanup(() => fixedSubscriptions.forEach(subscription => subscription.unsubscribe())),
    )

  /**
   * 替换本次实际读取的订阅，已退出的动态分支不再触发。
   */
  function replaceSubscriptions(tracking: Tracking, invalidate: () => void) {
    tracking.subscriptions.forEach(subscription => subscription.unsubscribe())
    tracking.subscriptions = [...tracking.dependencies]
      .filter(state => !fixedDependencies.has(state))
      .map(state => state._onTodoStepsChanged(invalidate))
  }

  /**
   * 根据失效的工作角色登记下一步，不重放已成功的业务函数。
   */
  function registerNextTodoStep(tracking: Tracking, isSideEffect: boolean) {
    if (isSideEffect && sideEffectTracking === tracking) options.registerTodoStep(createSideEffectTodoStep())
    else if (!isSideEffect && returnedStateTracking === tracking && !options.getQueuedTodoSteps()[0]?.dependency)
      options.registerTodoStep(createReturnedStateTodoStep(tracking.state!))
  }

  /**
   * 首次或原生等待恢复时求值，成功后的原生重算只报告失效。
   */
  function runPendingWork(tracking: Tracking, run: () => unknown, isSideEffect: boolean): boolean {
    /** 本次是否仍需首次求值或续接原生等待。 */
    const needsEvaluation =
      !tracking.outcome || ('error' in tracking.outcome && tracking.outcome.error instanceof NotReadyError)
    if (!needsEvaluation) return false

    /** 是否续接上次被 NotReady 阻挡的读取。 */
    const resuming = Boolean(tracking.outcome)
    tracking.dependencies.clear()
    try {
      tracking.outcome = { value: runWithTracking(run, tracking.dependencies) }
    } catch (error) {
      tracking.outcome = { error }
      if (error instanceof NotReadyError) throw error
    } finally {
      replaceSubscriptions(tracking, () => registerNextTodoStep(tracking, isSideEffect))
    }
    if (resuming) options.notify()
    return true
  }

  /**
   * 为实际读取创建原生执行步骤；成功结果复用，旧等待保留给旧切片。
   */
  function createTrackedTodoStep(run: () => unknown, tracking: Tracking, isSideEffect: boolean): TodoStep {
    /**
     * 实际消费时建立原生观察，作用域同时拥有依赖订阅。
     */
    function startNativeObservation() {
      if (isSideEffect) {
        if (
          sideEffectTracking?.outcome &&
          !('error' in sideEffectTracking.outcome && sideEffectTracking.outcome.error instanceof NotReadyError)
        )
          sideEffectTracking.dispose?.()
        sideEffectTracking = tracking
        if (
          returnedStateTracking?.outcome &&
          !('error' in returnedStateTracking.outcome && returnedStateTracking.outcome.error instanceof NotReadyError)
        )
          returnedStateTracking.dispose?.()
        returnedStateTracking = undefined
      } else {
        if (returnedStateTracking?.outcome) returnedStateTracking.dispose?.()
        returnedStateTracking = tracking
      }
      runWithOwner(options.owner, () =>
        createRoot(dispose => {
          tracking.dispose = dispose
          onCleanup(() => tracking.subscriptions.forEach(subscription => subscription.unsubscribe()))
          createEffect(
            () => runPendingWork(tracking, run, isSideEffect),
            {
              effect: didEvaluate => {
                if (!didEvaluate) registerNextTodoStep(tracking, isSideEffect)
              },
              error: error => {
                tracking.outcome = { error }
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
        if (!tracking.dispose) startNativeObservation()
        if (tracking.outcome && 'error' in tracking.outcome && tracking.outcome.error instanceof NotReadyError)
          options.observeTodoSteps()
        /** 本次求值的结果或等待。 */
        const result = tracking.outcome!
        if ('error' in result) throw result.error
        if (isSideEffect && isState(result.value)) {
          tracking.returnedTodoStep ??= createReturnedStateTodoStep(result.value)
          return tracking.returnedTodoStep.readOutcome!()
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
    const tracking: Tracking = { dependencies: new Set(), subscriptions: [] }

    /** 优先覆盖旧返回值工作的来源步骤。 */
    const todoStep = createTrackedTodoStep(
      () => (typeof options.sideEffect === 'function' ? options.sideEffect() : options.sideEffect),
      tracking,
      true,
    )
    todoStep.dependency = true
    return todoStep
  }

  /**
   * 跟随成功返回的 State，不重新执行来源函数。
   */
  function createReturnedStateTodoStep(state: StateCore): TodoStep {
    /** 本次返回值读取的依赖与结果。 */
    const tracking: Tracking = { dependencies: new Set(), subscriptions: [], state }
    return createTrackedTodoStep(() => state._read(), tracking, false)
  }

  return { computeResult, createSideEffectTodoStep, createReturnedStateTodoStep }
}

/**
 * State 的惰性追踪执行器。
 *
 * 激活接入固定依赖，通用执行保存求值结果并恢复等待。
 *
 * 来源与返回 State 各自登记后续待办，原生观察交给 Solid。
 */
import { isFunction, type Subscription } from '@edsolater/fnkit'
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

  /** 一次构造计算，或每次工作选定的 State 输入。 */
  compute?: Accessor<unknown> | StateCore | readonly StateCore[]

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
  /** 本次实际读取的依赖。 */
  dependencies: Set<StateCore>

  /** 当前依赖的同步通知订阅。 */
  subscriptions: Subscription[]

  /** 已成功返回的原始值或错误。 */
  outcome?: NonNullable<TodoStep['outcome']>

  /** 本次原生等待与追踪的清理入口。 */
  dispose?: () => void
}

/**
 * 判断本次读取是否正在等待原生异步结果。
 */
function isWaitingForRead(tracking?: Tracking): boolean {
  return Boolean(tracking?.outcome && 'error' in tracking.outcome && tracking.outcome.error instanceof NotReadyError)
}

/**
 * 释放已结束的观察；未完成的读取留给已有切片。
 */
function disposeCompletedTracking(tracking?: Tracking) {
  if (tracking?.outcome && !isWaitingForRead(tracking)) tracking.dispose?.()
}

/**
 * 选定 State 当时的完整产物；同步值也保留本次结果。
 */
function selectInputReader(input: StateCore): Accessor<unknown> {
  /** 已接管步骤的固定完成读端。 */
  const read = input._getCompletionReader()
  if (read) return read

  /** 没有待办时已经完成的当下值。 */
  const value = input._read()
  return () => value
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

  /** 一次构造计算，或持续提供输入的 State。 */
  const compute = options.compute

  /** 持续 compute 优先，否则消费直接给定的读取输入。 */
  const stateInput = isState(compute) || Array.isArray(compute) ? compute : options.sideEffect

  /** 每次工作选定的 State 输入，单项和数组遵循同一规则。 */
  const inputStates = isState(stateInput)
    ? [stateInput]
    : Array.isArray(stateInput) && stateInput.every(isState)
      ? stateInput
      : undefined

  /** 构造计算的同一份结果，Promise 不重新创建。 */
  const computeResult = isFunction(compute)
    ? untrack(() => runWithTracking(compute, fixedDependencies))
    : undefined
  if (inputStates) inputStates.forEach(state => fixedDependencies.add(state))

  /** 是否已经开始读取，激活后响应固定依赖。 */
  let activated = false

  /**
   * 首次读取时接入固定依赖，不恢复已覆盖的待办。
   */
  function activate() {
    if (activated) return
    activated = true
    /** 固定依赖变化只登记来源工作。 */
    const subscriptions = [...fixedDependencies].map(state =>
      state._onTodoStepsChanged(() => options.registerTodoStep(createSideEffectTodoStep())),
    )
    if (options.owner)
      runWithOwner(options.owner, () =>
        onCleanup(() => subscriptions.forEach(subscription => subscription.unsubscribe())),
      )
  }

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
   * 解析本次读取结果；成功后只报告失效，不重复求值。
   */
  function resolveStateEffect(tracking: Tracking, run: () => unknown, invalidate: () => void): boolean {
    if (tracking.outcome && !isWaitingForRead(tracking)) return false

    /** 是否续接上次被 NotReady 阻挡的读取。 */
    const resuming = Boolean(tracking.outcome)
    tracking.dependencies.clear()
    try {
      tracking.outcome = { value: runWithTracking(run, tracking.dependencies) }
    } catch (error) {
      tracking.outcome = { error }
      if (error instanceof NotReadyError) throw error
    } finally {
      replaceSubscriptions(tracking, invalidate)
    }
    if (resuming) options.notify()
    return true
  }

  /**
   * 创建一次惰性追踪；首次消费时替换当前执行，使用返回的回调登记失效。
   */
  function createTrackedTodoStep(run: () => unknown, replaceCurrentExecution: (tracking: Tracking) => () => void) {
    /** 本次执行独占的依赖与结果。 */
    const tracking: Tracking = { dependencies: new Set(), subscriptions: [] }

    /**
     * 实际消费时建立原生观察，作用域同时拥有依赖订阅。
     */
    function startNativeObservation() {
      /** 当前记录失效时登记后续工作，不重新求值。 */
      const invalidate = replaceCurrentExecution(tracking)
      runWithOwner(options.owner, () =>
        createRoot(dispose => {
          tracking.dispose = dispose
          onCleanup(() => tracking.subscriptions.forEach(subscription => subscription.unsubscribe()))
          createEffect(
            () => resolveStateEffect(tracking, run, invalidate),
            {
              effect: didEvaluate => {
                if (!didEvaluate) invalidate()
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
      absolute: true as const,
      run,
      readOutcome() {
        activate()
        if (!tracking.dispose) startNativeObservation()
        if (isWaitingForRead(tracking)) options.observeTodoSteps()
        /** 本次求值的结果或等待。 */
        const result = tracking.outcome!
        if ('error' in result) throw result.error
        return result
      },
    }
  }

  /**
   * 登记来源求值；返回 State 后继续跟随它，不重放来源函数。
   */
  function createSideEffectTodoStep(): TodoStep {
    /** 本步消费的读取阶段输入。 */
    const sideEffect = options.sideEffect

    /** 来源成功返回 State 后的独立读取。 */
    let returnedTodoStep: TodoStep | undefined

    /** 本次来源选中的全部输入产物，后续恢复不改选。 */
    let inputReaders: Accessor<unknown>[] | undefined

    /**
     * 读取本次输入产物，再调用 sideEffect，保留其原始返回值。
     */
    function readSideEffect() {
      if (!inputStates) return isFunction(sideEffect) ? sideEffect() : sideEffect
      inputReaders ??= inputStates.map(selectInputReader)

      /** State 数组按原顺序组合完成值。 */
      const input = Array.isArray(compute) || Array.isArray(sideEffect)
        ? inputReaders.map(read => read())
        : inputReaders[0]()
      return isFunction(sideEffect) ? untrackStateReads(() => sideEffect(input)) : input
    }

    /** 本次来源求值；消费时替换旧来源及其返回值观察。 */
    const todoStep = createTrackedTodoStep(
      readSideEffect,
      tracking => {
        disposeCompletedTracking(sideEffectTracking)
        sideEffectTracking = tracking
        disposeCompletedTracking(returnedStateTracking)
        returnedStateTracking = undefined
        return () => {
          if (sideEffectTracking === tracking) options.registerTodoStep(createSideEffectTodoStep())
        }
      },
    )
    return {
      ...todoStep,
      dependency: true,
      readOutcome() {
        /** 来源函数的同一份结果。 */
        const result = todoStep.readOutcome()
        if (isState(result.value)) {
          returnedTodoStep ??= createReturnedStateTodoStep(result.value)
          return returnedTodoStep.readOutcome!()
        }
        return result
      },
    }
  }

  /**
   * 跟随已返回的 State；来源待办优先，旧返回值不接管新来源。
   */
  function createReturnedStateTodoStep(state: StateCore): TodoStep {
    return createTrackedTodoStep(() => state._read(), tracking => {
      if (returnedStateTracking?.outcome) returnedStateTracking.dispose?.()
      returnedStateTracking = tracking
      return () => {
        if (returnedStateTracking === tracking && !options.getQueuedTodoSteps()[0]?.dependency)
          options.registerTodoStep(createReturnedStateTodoStep(state))
      }
    })
  }

  return { computeResult, activate, createSideEffectTodoStep, createReturnedStateTodoStep }
}

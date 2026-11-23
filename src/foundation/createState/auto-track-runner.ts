/**
 * State 的惰性追踪执行器。
 *
 * 已知输入直接传递待办引用，读波共享同步前缀与完整结果。
 *
 * 让依赖变化只登记待办，业务计算留到读取，并保留原生异步等待。
 */
import { isFunction, type Subscription } from '@edsolater/fnkit'
import {
  createEffect,
  createRoot,
  createSignal,
  getObserver,
  onCleanup,
  runWithOwner,
  untrack,
  NotReadyError,
  type Accessor,
  type Owner,
} from 'solid-js'
import { isState, type StateCore } from './core'
import type { TodoStep, StateProduct, CompletedResult } from './state-steps'

/** 当前实际求值的读波，记录本次消费的输入。 */
let activeReadWave:
  | {
      /** 本次业务求值的原生观察者。 */
      observer: ReturnType<typeof getObserver>

      /** 本次实际读取的 State。 */
      dependencies: Set<StateCore>

      /** 本次读波已经选中的输入产物。 */
      productsByState?: Map<StateCore, StateProduct>

      /** 本次执行记录，用于保存实际消费的成功产物。 */
      execution?: ExecutionRecord
    }
  | undefined

/**
 * 将当前 State 记入本次实际读取，不执行或订阅其值。
 */
export function collectStateDependency(state: StateCore): boolean {
  if (!activeReadWave || activeReadWave.observer !== getObserver()) return false
  activeReadWave.dependencies.add(state)
  return true
}

/**
 * 读取本波选定的 State 同步产物，首次读取才补入未知输入。
 */
export function readTrackedStateResult(state: StateCore): CompletedResult | undefined {
  if (!activeReadWave || activeReadWave.observer !== getObserver()) return undefined
  activeReadWave.dependencies.add(state)

  /** 本波已经选定的输入产物。 */
  let product = activeReadWave.productsByState?.get(state)
  if (!product) {
    product = state._getReadProduct()
    activeReadWave.productsByState?.set(state, product)
  }
  try {
    /** 业务 val 得到的同一成功步骤产物。 */
    const result = runWithOwner(null, () => untrack(product.readCurrent))
    activeReadWave.execution?.consumedResultsByState.set(state, result)
    return result
  } catch (error) {
    if (error instanceof NotReadyError && activeReadWave.execution)
      activeReadWave.execution.stateWaitingError = error
    throw error
  }
}

/**
 * 执行业务函数而不登记 State 或原生依赖，结束后恢复外层追踪。
 */
export function untrackStateReads<T>(run: () => T): T {
  /** 本次调用结束后恢复的外层 State 读取语境。 */
  const parent = activeReadWave
  activeReadWave = undefined
  try {
    return untrack(run)
  } finally {
    activeReadWave = parent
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

/** 一次实际求值的结果、输入引用与原生观察；成功后可跨 Step 共享。 */
type ExecutionRecord = {
  /** 本次实际读取的依赖。 */
  dependencies: Set<StateCore>

  /** 本次读波持有的输入产物，完成后释放引用。 */
  productsByState: Map<StateCore, StateProduct>

  /** 实际消费的成功步骤产物，引用不按值去重。 */
  consumedResultsByState: Map<StateCore, CompletedResult>

  /** 原生输入已变化，本次成功结果不再供新工作复用。 */
  isNativeInvalidated: boolean

  /** 本次 State 读取实际抛出的等待，区分原生输入的等待。 */
  stateWaitingError?: NotReadyError

  /** 当前依赖的同步通知订阅。 */
  subscriptions: Subscription[]

  /** 本次返回结果或抛出的错误。 */
  outcome?: NonNullable<TodoStep['outcome']>

  /** 本次原生等待与追踪的清理入口。 */
  dispose?: () => void
}

/** 追踪步骤的业务求值、已选输入与观察归属，不执行业务。 */
type TrackedStepOptions = {
  /**
   * 执行本步读取阶段的业务逻辑。
   */
  run(): unknown

  /** State 对应的本波输入产物，完成后释放引用。 */
  productsByState: Map<StateCore, StateProduct>

  /** 可供同步前缀复用的上一次成功执行。 */
  previousExecution?: ExecutionRecord

  /**
   * 接入本次实际求值，返回依赖变化时登记下一步的函数。
   */
  replaceCurrentExecution(execution: ExecutionRecord): (cause: 'state' | 'native') => void

  /**
   * 判断这次观察是否仍由当前 State 持有。
   */
  isCurrentExecution(execution: ExecutionRecord): boolean
}

/**
 * 判断本次读取是否正在等待原生异步结果。
 */
function isWaitingForRead(execution?: ExecutionRecord): boolean {
  return Boolean(execution?.outcome && 'error' in execution.outcome && execution.outcome.error instanceof NotReadyError)
}

/**
 * 判断本次等待是否由实际 State 读取产生。
 */
function isWaitingForState(execution?: ExecutionRecord): boolean {
  return Boolean(execution?.outcome && 'error' in execution.outcome && execution.stateWaitingError === execution.outcome.error)
}

/**
 * 释放已结束的观察；未完成的读取留给已有切片。
 */
function disposeCompletedExecution(execution?: ExecutionRecord) {
  if (execution?.outcome && !isWaitingForRead(execution)) execution.dispose?.()
}

/**
 * 在本波输入上执行，收集实际消费的 State。
 */
function runWithReadWave<T>(run: () => T, dependencies: Set<StateCore>, productsByState?: Map<StateCore, StateProduct>, execution?: ExecutionRecord): T {
  /** 嵌套读取结束后的外层语境。 */
  const parent = activeReadWave
  activeReadWave = { observer: getObserver(), dependencies, productsByState, execution }
  try {
    return run()
  } finally {
    activeReadWave = parent
  }
}

/**
 * 执行 compute，登记 sideEffect 的惰性执行，并追踪实际依赖。
 */
export function createAutoTrackRunner(options: AutoTrackRunnerOptions) {
  /** 构造期间确认的固定依赖，不随读取分支改变。 */
  const fixedDependencies = new Set<StateCore>()

  /** 当前最新的来源工作，与原生观察的执行记录分开。 */
  let currentSideEffectStep: TodoStep | undefined

  /** 当前来源的实际执行。 */
  let currentSideEffectExecution: ExecutionRecord | undefined

  /** 当前跟随的返回 State 换源时解除这份订阅。 */
  let returnedStateSubscription: Subscription | undefined

  /** 一次构造计算，或持续提供输入的 State。 */
  const compute = options.compute

  /** 读取时交付的值或执行的函数。 */
  const sideEffect = options.sideEffect

  /** 持续 compute 优先，否则消费直接给定的读取输入。 */
  const stateInput = isState(compute) || Array.isArray(compute) ? compute : sideEffect

  /** 每次工作选定的 State 输入，单项和数组遵循同一规则。 */
  const inputStates = isState(stateInput)
    ? [stateInput]
    : Array.isArray(stateInput) && stateInput.every(isState)
      ? stateInput
      : undefined

  /** 构造计算的同一份结果，Promise 不重新创建。 */
  const computeResult = isFunction(compute)
    ? untrack(() => runWithReadWave(compute, fixedDependencies))
    : undefined
  if (inputStates) inputStates.forEach(state => fixedDependencies.add(state))

  if (fixedDependencies.size) {
    /** 固定来源的订阅随创建作用域释放。 */
    const fixedSubscriptions = Array.from(fixedDependencies, state =>
      state._onTodoStepsChanged(() => options.registerTodoStep(createSideEffectTodoStep(currentSideEffectExecution))),
    )
    if (options.owner)
      runWithOwner(options.owner, () =>
        onCleanup(() => fixedSubscriptions.forEach(subscription => subscription.unsubscribe())),
      )
  }

  /**
   * 替换本次实际读取的订阅，已退出的动态分支不再触发。
   */
  function replaceSubscriptions(execution: ExecutionRecord, invalidate: (cause: 'state' | 'native') => void) {
    execution.subscriptions.forEach(subscription => subscription.unsubscribe())
    execution.subscriptions.length = 0
    for (const state of execution.dependencies) {
      if (!fixedDependencies.has(state))
        execution.subscriptions.push(state._onTodoStepsChanged(() => invalidate('state')))
    }
  }

  /**
   * 执行一次业务计算，并按实际读取替换动态依赖。
   */
  function evaluateWithDependencies(execution: ExecutionRecord, run: () => unknown, invalidate: (cause: 'state' | 'native') => void): NonNullable<TodoStep['outcome']> {
    execution.dependencies.clear()
    execution.consumedResultsByState.clear()
    execution.stateWaitingError = undefined

    /** 此次真正求值形成的结果。 */
    let outcome: NonNullable<TodoStep['outcome']>
    try {
      outcome = { value: runWithReadWave(run, execution.dependencies, execution.productsByState, execution) }
    } catch (error) {
      outcome = { error }
    }
    replaceSubscriptions(execution, invalidate)
    return outcome
  }

  /**
   * 读取本波输入的同步前缀，按产物引用判断能否复用执行与观察。
   */
  function readInputsAndCheckReuse(execution: ExecutionRecord | undefined, productsByState: Map<StateCore, StateProduct>): execution is ExecutionRecord {
    if (!execution?.outcome || execution.isNativeInvalidated || 'error' in execution.outcome || !execution.consumedResultsByState.size) return false
    /** 逐项核对实际消费过的 State 与成功产物。 */
    for (const [state, consumed] of execution.consumedResultsByState) {
      /** 本波选择的输入产物。 */
      const product = productsByState.get(state) ?? state._getReadProduct()
      productsByState.set(state, product)
      if (runWithOwner(null, () => untrack(product.readCurrent)) !== consumed) return false
    }
    return true
  }

  /**
   * 解析本次同步结果；成功后的原生重算只报告失效。
   */
  function resolveStateEffect(execution: ExecutionRecord, run: () => unknown, invalidate: (cause: 'state' | 'native') => void): boolean {
    if (execution.outcome && !isWaitingForRead(execution)) return false

    /** 是否续接上次被 NotReady 阻挡的读取。 */
    const isResuming = Boolean(execution.outcome)
    execution.outcome = evaluateWithDependencies(execution, run, invalidate)
    if ('error' in execution.outcome && execution.outcome.error instanceof NotReadyError && execution.stateWaitingError !== execution.outcome.error)
      throw execution.outcome.error
    if (isResuming) options.notify()
    return true
  }

  /**
   * 同步前缀共享成功执行；输入真正完成后才建立下一次求值与观察。
   */
  function createTrackedTodoStep({
    run,
    productsByState,
    previousExecution,
    replaceCurrentExecution,
    isCurrentExecution,
  }: TrackedStepOptions) {
    /** 本波同步前缀的执行，可能与上一波共享。 */
    let prefixExecution: ExecutionRecord | undefined

    /** 完整输入所需的新执行，不改写旧成功执行。 */
    let fullExecution: ExecutionRecord | undefined

    /** 本步基于完整输入取得的原始结果，所有读端共用。 */
    let fullOutcome: NonNullable<TodoStep['outcome']> | undefined

    /** 等待本波完整输入的原生读端。 */
    let readFullOutcome: Accessor<NonNullable<TodoStep['outcome']>> | undefined

    /**
     * 实际求值时同时建立原生观察和依赖订阅。
     */
    function execute(): ExecutionRecord {
      /** 一次实际执行的结果、观察与消费记录。 */
      const execution: ExecutionRecord = { dependencies: new Set(), productsByState, consumedResultsByState: new Map(), subscriptions: [], isNativeInvalidated: false }

      /** 当前执行失效时登记后续工作。 */
      const invalidate = replaceCurrentExecution(execution)
      runWithOwner(options.owner, () => createRoot(dispose => {
        execution.dispose = dispose
        onCleanup(() => execution.subscriptions.forEach(subscription => subscription.unsubscribe()))
        createEffect(() => resolveStateEffect(execution, run, invalidate), {
          effect: didEvaluate => {
            if (!didEvaluate) {
              execution.isNativeInvalidated = true
              invalidate('native')
            }
          },
          error: error => {
            execution.outcome = { error }
            options.notify()
          },
        }, { defer: true })
      }))
      return execution
    }

    /**
     * 取得一次执行的结果，等待和错误保留原样。
     */
    function readExecutionOutcome(execution: ExecutionRecord) {
      if (isWaitingForRead(execution)) options.observeTodoSteps()

      /** 同一次实际执行的结果。 */
      const result = execution.outcome!
      if ('error' in result) throw result.error
      return result
    }

    /**
     * 共享旧成功执行，或在本次读取才真正求值。
     */
    function readCurrent() {
      if (fullOutcome) return fullOutcome
      prefixExecution ??= readInputsAndCheckReuse(previousExecution, productsByState) ? previousExecution : execute()
      previousExecution = undefined
      return readExecutionOutcome(prefixExecution)
    }

    /**
     * 保存完整输入的原始结果，释放已退出的观察，不影响旧切片。
     */
    function completeStep(execution: ExecutionRecord) {
      fullOutcome = readExecutionOutcome(execution)
      previousExecution = undefined
      productsByState.clear()
      if (prefixExecution && prefixExecution !== execution && !isCurrentExecution(prefixExecution)) prefixExecution.dispose?.()
      if (!isCurrentExecution(execution)) execution.dispose?.()
      return fullOutcome
    }

    /**
     * 等待已选输入，实际输入变化才建立下一次业务求值。
     */
    function readOutcome(): NonNullable<TodoStep['outcome']> {
      if (fullOutcome) return fullOutcome
      try {
        readCurrent()
      } catch (error) {
        if (!(error instanceof NotReadyError) || prefixExecution?.stateWaitingError !== error) throw error
      }
      if (!readFullOutcome && productsByState.values().every(product => product.finished)) return completeStep(prefixExecution!)
      readFullOutcome ??= runWithOwner(null, () => createSignal(() => {
        if (fullOutcome) return fullOutcome
        /** 等待本波选定的每份输入产物。 */
        for (const product of productsByState.values()) product.read()
        if (prefixExecution && isWaitingForRead(prefixExecution) && !isWaitingForState(prefixExecution)) {
          options.observeTodoSteps()
          return readExecutionOutcome(prefixExecution)
        }
        fullExecution ??= readInputsAndCheckReuse(prefixExecution, productsByState) ? prefixExecution : execute()
        /** 完整产物的同一份成功结果。 */
        const result = completeStep(fullExecution)
        options.notify()
        return result
      }, { lazy: true })[0])
      return readFullOutcome()
    }

    return { absolute: true as const, run, readCurrent, readOutcome }
  }

  /** 取得显式输入在本次读波中的值。 */
  function readInputValue(state: StateCore) {
    return readTrackedStateResult(state)!.value
  }

  /** 按声明形状读取参数；显式输入负责追踪，转换函数只消费值。 */
  function readSideEffect() {
    if (!inputStates) return isFunction(sideEffect) ? sideEffect() : sideEffect

    /** 单项直接传值，元组按声明顺序传值。 */
    const input = Array.isArray(stateInput) ? inputStates.map(readInputValue) : readInputValue(inputStates[0])
    return isFunction(sideEffect) ? untrackStateReads(() => sideEffect(input)) : input
  }

  /**
   * 登记来源求值；返回 State 后继续跟随它，不重放来源函数。
   */
  function createSideEffectTodoStep(previousExecution?: ExecutionRecord): TodoStep {
    /** 最近一次返回的 State 及其独立读取。 */
    let returnedState: StateCore | undefined

    /** 当前返回值所对应的共享步骤。 */
    let returnedTodoStep: TodoStep | undefined

    /** 已知输入在登记时传递产物引用，未知输入在实际读取时补入。 */
    const productsByState = new Map<StateCore, StateProduct>()
    if (inputStates) inputStates.forEach(state => productsByState.set(state, state._getReadProduct()))
    previousExecution?.consumedResultsByState.forEach((_, state) => {
      if (!productsByState.has(state)) productsByState.set(state, state._getReadProduct())
    })

    /** 本次来源求值；消费时替换旧来源及其返回值观察。 */
    const todoStep = createTrackedTodoStep({
      run: readSideEffect,
      productsByState,
      previousExecution,
      replaceCurrentExecution: execution => {
        if (currentSideEffectStep === step) {
          disposeCompletedExecution(currentSideEffectExecution)
          currentSideEffectExecution = execution
          returnedStateSubscription?.unsubscribe()
        }
        return cause => {
          if (currentSideEffectExecution === execution)
            options.registerTodoStep(createSideEffectTodoStep(cause === 'state' ? execution : undefined))
        }
      },
      isCurrentExecution: execution => currentSideEffectExecution === execution,
    })

    /**
     * 同一返回节点复用读取步骤，新的返回节点替换当前跟随。
     */
    function getOrCreateReturnedStateStep(result: NonNullable<TodoStep['outcome']>) {
      if ('error' in result || !isState(result.value)) return undefined
      if (returnedState !== result.value) {
        returnedState = result.value
        returnedTodoStep = createReturnedStateTodoStep(result.value, currentSideEffectStep === step)
      }
      return returnedTodoStep
    }

    /** 本波来源步骤，在登记后取得当前工作身份。 */
    const step: TodoStep = {
      ...todoStep,
      /**
       * 读取同步前缀，返回 State 时接续其同步产物。
       */
      readCurrent() {
        /** 本步已经成功的同步结果。 */
        const result = todoStep.readCurrent()
        return getOrCreateReturnedStateStep(result)?.readCurrent!() ?? result
      },

      /**
       * 读取完整结果，返回 State 时接续其完整产物。
       */
      readOutcome() {
        /** 同一产物的完整结果。 */
        const result = todoStep.readOutcome()
        return getOrCreateReturnedStateStep(result)?.readOutcome!() ?? result
      },
    }
    currentSideEffectStep = step
    return step
  }

  /**
   * 固定已知 State 的产物。只有当前来源跟随更新，旧切片只消费已选产物。
   */
  function createReturnedStateTodoStep(state: StateCore, follow = true): TodoStep {
    /** 本次登记选定的上游工作，读取阶段与完整切片共享。 */
    const outcome = { value: state, product: state._getReadProduct() }

    if (follow) {
      /** 建立跟随时的 sideEffect 步骤；后登记的步骤可切换返回值。 */
      const sideEffectStepAtSubscription = currentSideEffectStep
      if (!returnedStateSubscription && options.owner)
        runWithOwner(options.owner, () => onCleanup(() => returnedStateSubscription?.unsubscribe()))
      returnedStateSubscription?.unsubscribe()
      returnedStateSubscription = state._onTodoStepsChanged(() => {
        if (!currentSideEffectStep || currentSideEffectStep === sideEffectStepAtSubscription)
          options.registerTodoStep(createReturnedStateTodoStep(state, false))
      })
    }

    /** 交给管理器按同步或完整读取方式消费。 */
    const read = () => outcome
    return { absolute: true, run: () => state, readCurrent: read, readOutcome: read }
  }

  /** 本地覆盖后，旧切片仍能求值，只有新登记的来源步骤可以接管订阅。 */
  function releaseSideEffectStep() {
    currentSideEffectStep = undefined
  }

  return { computeResult, createSideEffectTodoStep, createReturnedStateTodoStep, releaseSideEffectStep }
}

/**
 * 依赖变化时先登记更新，等到读取时再计算。同一轮读取共用选定的输入和已完成的结果。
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

/** 本轮计算读过的输入和依赖。 */
let activeReadWave:
  | {
      /** 本次业务求值的原生观察者。 */
      observer: ReturnType<typeof getObserver>

      /** 本次实际读取的 State。 */
      dependencies: Set<StateCore>

      /** 本轮为每个 State 选定的读取入口。 */
      productsByState?: Map<StateCore, StateProduct>

      /** 本轮执行记录，保存实际读到的结果。 */
      execution?: ExecutionRecord
    }
  | undefined

/**
 * 把 State 记作本轮依赖，不取值也不订阅。
 * @param state - 本次读到的节点
 * @returns 当前观察者是否接收了这项依赖
 */
export function collectStateDependency(state: StateCore): boolean {
  if (!activeReadWave || activeReadWave.observer !== getObserver()) return false
  activeReadWave.dependencies.add(state)
  return true
}

/**
 * 读取本轮选定的值。首次遇到的节点会加入本轮依赖。
 * @param state - 待读取的节点
 * @returns 当前读取结果，未参与追踪时返回 undefined
 * @example
 * const count = createState(2)
 * runWithReadWave(() => readTrackedStateResult(count), new Set()) // { value: 2 }
 */
export function readTrackedStateResult(state: StateCore): CompletedResult | undefined {
  if (!activeReadWave || activeReadWave.observer !== getObserver()) return undefined
  activeReadWave.dependencies.add(state)

  /** 本轮为这个 State 选定的读取入口。 */
  let product = activeReadWave.productsByState?.get(state)
  if (!product) {
    product = state._getReadProduct()
    activeReadWave.productsByState?.set(state, product)
  }
  try {
    /** 本次读取的结果对象，val 取其中的值。 */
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
 * 暂停 State 和 Solid 的依赖追踪，执行完函数再恢复。
 * @param run - 执行操作（不收集依赖）
 * @returns 操作的原始结果
 */
export function untrackStateReads<T>(run: () => T): T {
  /** 外层的 State 读取记录。 */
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
  /** 读取时用到的来源。 */
  sideEffect: unknown

  /** 一次构造计算，或每次工作选定的 State 输入。 */
  compute?: Accessor<unknown> | StateCore | readonly StateCore[]

  /** 来源执行所属的 Solid 作用域。 */
  owner: Owner | null

  /** 等待本次原生读取取得进展。 */
  observeTodoSteps: Accessor<TodoStep[]>

  /**
   * 登记后续读取的单步记录，不立即计算。
   * @param todoStep - 留到读取时执行的步骤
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

  /** 本轮选定的输入，算完后释放引用。 */
  productsByState: Map<StateCore, StateProduct>

  /** 实际读到的结果对象。值相等也保留各自的引用。 */
  consumedResultsByState: Map<StateCore, CompletedResult>

  /** 读取 State 时抛出的等待信号，用来和 Solid 自身的等待区分。 */
  stateWaitingError?: NotReadyError

  /** 当前依赖的同步通知订阅。 */
  subscriptions: Subscription[]

  /** 本次返回结果或抛出的错误。 */
  outcome?: NonNullable<TodoStep['outcome']>

  /** 本次原生等待与追踪的清理入口。 */
  dispose?: () => void
}

/**
 * 判断这次读取是否还在等结果。
 * @param execution - 本次执行记录
 * @returns 读取抛出 NotReadyError 时为 true
 */
function isWaitingForRead(execution?: ExecutionRecord): boolean {
  return Boolean(execution?.outcome && 'error' in execution.outcome && execution.outcome.error instanceof NotReadyError)
}

/**
 * 确认这次等待是否由读取 State 引起。
 * @param execution - 本次执行记录
 * @returns 本次捕获的错误与读取 State 时记录的是同一个对象，就返回 true
 */
function isWaitingForState(execution?: ExecutionRecord): boolean {
  return Boolean(execution?.outcome && 'error' in execution.outcome && execution.stateWaitingError === execution.outcome.error)
}

/**
 * 读取结束后取消监听。还在等结果时保留监听。
 * @param execution - 要清理的执行记录，没有结果时跳过
 */
function disposeCompletedExecution(execution?: ExecutionRecord) {
  if (execution?.outcome && !isWaitingForRead(execution)) execution.dispose?.()
}

/**
 * 用本轮输入计算，记下读过哪些 State。
 * @param run - 本轮计算
 * @param dependencies - 接收实际读取的节点
 * @param productsByState - 记录本轮选定的输入
 * @param execution - 记录读到的结果和等待原因
 * @returns 本轮计算结果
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
 * 创建时执行 compute 函数，首次读取时才执行 sideEffect 函数。
 * @param options - 来源、作用域及宿主通知接口
 * @returns 初始计算结果和创建读取步骤的方法
 * @example
 * // options 提供作用域和更新通知
 * const runner = createAutoTrackRunner({ ...options, compute: () => 2, sideEffect: () => 3 })
 * runner.computeResult // 2
 * runner.createSideEffectTodoStep().readCurrent?.() // { value: 3 }
 */
export function createAutoTrackRunner(options: AutoTrackRunnerOptions) {
  /** 构造期间确认的固定依赖，不随读取分支改变。 */
  const fixedDependencies = new Set<StateCore>()

  /** 最近登记的读取步骤，和实际执行记录分开保存。 */
  let currentSideEffectStep: TodoStep | undefined

  /** 当前来源的执行记录。 */
  let currentSideEffectExecution: ExecutionRecord | undefined

  /** 对返回值 State 的订阅。换成另一个 State 时取消。 */
  let returnedStateSubscription: Subscription | undefined

  /** 一次构造计算，或持续提供输入的 State。 */
  const compute = options.compute

  /** 读取时要用的值或要调用的函数。 */
  const sideEffect = options.sideEffect

  /** 优先用 compute 中持续更新的 State，否则用直接传入的来源。 */
  const stateInput = isState(compute) || Array.isArray(compute) ? compute : sideEffect

  /** 本轮输入的 State 列表，单个 State 也放进数组。 */
  const inputStates = isState(stateInput)
    ? [stateInput]
    : Array.isArray(stateInput) && stateInput.every(isState)
      ? stateInput
      : undefined

  /** 构造计算的同一份结果，Promise 不重新创建。 */
  const computeResult = !isState(compute) && isFunction(compute)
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
        onCleanup(() => unsubscribeAll(fixedSubscriptions)),
      )
  }

  /**
   * 按这次读到的节点重新订阅。退出分支后，旧依赖的变化不再触发更新。
   * @param execution - 保存本轮订阅，释放旧订阅
   * @param invalidate - 通知宿主（依赖变化时）
   */
  function replaceSubscriptions(execution: ExecutionRecord, invalidate: () => void) {
    unsubscribeAll(execution.subscriptions)
    execution.subscriptions.length = 0
    for (const state of execution.dependencies) {
      if (!fixedDependencies.has(state))
        execution.subscriptions.push(state._onTodoStepsChanged(invalidate))
    }
  }

  /**
   * 执行一次计算，并按这次读取更新依赖。
   * @param execution - 本轮依赖与输入记录
   * @param invalidate - 通知宿主（依赖变化时）
   * @returns 成功时得到 { value }，抛错时得到 { error }
   * @example
   * // 来源函数返回 3
   * evaluateWithDependencies(execution, invalidate) // { value: 3 }
   */
  function evaluateWithDependencies(execution: ExecutionRecord, invalidate: () => void): NonNullable<TodoStep['outcome']> {
    execution.dependencies.clear()
    execution.consumedResultsByState.clear()
    execution.stateWaitingError = undefined

    /** 本次计算结果。 */
    let outcome: NonNullable<TodoStep['outcome']>
    try {
      outcome = { value: runWithReadWave(readSideEffect, execution.dependencies, execution.productsByState, execution) }
    } catch (error) {
      outcome = { error }
    }
    replaceSubscriptions(execution, invalidate)
    return outcome
  }

  /**
   * 核对上次读过的输入，判断能否复用上次结果。
   * @param execution - 上次的执行记录（用来对比输入）
   * @param productsByState - 记录本轮选定的输入
   * @returns 上次计算成功、读过输入且所有结果引用都没变时为 true
   */
  function readInputsAndCheckReuse(execution: ExecutionRecord | undefined, productsByState: Map<StateCore, StateProduct>): execution is ExecutionRecord {
    if (!execution?.outcome || 'error' in execution.outcome || !execution.consumedResultsByState.size) return false
    /** 只比较上次读过的 State，逐个检查结果引用。 */
    for (const [state, consumed] of execution.consumedResultsByState) {
      /** 本轮选定的读取入口。 */
      const product = productsByState.get(state) ?? state._getReadProduct()
      productsByState.set(state, product)
      if (runWithOwner(null, () => untrack(product.readCurrent)) !== consumed) return false
    }
    return true
  }

  /**
   * 尝试取得同步结果。成功后再收到依赖通知，只标记结果失效。
   * @param execution - 保存本轮结果
   * @param invalidate - 通知宿主重新计算（动态依赖变化时）
   * @returns 本轮是否实际求值
   */
  function resolveStateEffect(execution: ExecutionRecord, invalidate: () => void): boolean {
    if (execution.outcome && !isWaitingForRead(execution)) return false

    /** 是否续接上次被 NotReady 阻挡的读取。 */
    const isResuming = Boolean(execution.outcome)
    execution.outcome = evaluateWithDependencies(execution, invalidate)
    if ('error' in execution.outcome && execution.outcome.error instanceof NotReadyError && execution.stateWaitingError !== execution.outcome.error)
      throw execution.outcome.error
    if (isResuming) options.notify()
    return true
  }

  /**
   * 先读当前可用的结果。等输入就绪后，能复用上次计算就不重算。
   * @param productsByState - 当前步骤选定的输入
   * @param previousExecution - 尝试复用上次结果
   * @param isCurrentStep - 检查宿主是否仍在跟随这一步
   * @returns readCurrent 取当前结果，readOutcome 等本轮输入全部就绪
   * @example
   * // 来源是 () => 3，没有待完成的输入。
   * const readers = createSideEffectReaders(new Map(), undefined, () => true)
   * readers.readCurrent() === readers.readOutcome() // true，共用第一次求值的结果
   */
  function createSideEffectReaders(
    productsByState: Map<StateCore, StateProduct>,
    previousExecution: ExecutionRecord | undefined,
    isCurrentStep: () => boolean,
  ) {
    /** 本轮的执行记录（输入没变时可沿用上次的记录）。 */
    let prefixExecution: ExecutionRecord | undefined

    /** 输入全部就绪后的执行记录，旧记录保留。 */
    let fullExecution: ExecutionRecord | undefined

    /** 输入全部就绪后的原始结果，所有读取共用。 */
    let fullOutcome: NonNullable<TodoStep['outcome']> | undefined

    /** 等本轮输入全部就绪的 Solid 读取函数。 */
    let readFullOutcome: Accessor<NonNullable<TodoStep['outcome']>> | undefined

    /**
     * 执行一次计算，同时订阅它读到的依赖。
     * @returns 本轮记录（含结果和订阅）
     * @example
     * // 来源只读取了 count。
     * const record = execute()
     * record.dependencies.has(count) // true
     */
    function execute(): ExecutionRecord {
      /** 这次计算的结果、订阅和读过的输入。 */
      const execution: ExecutionRecord = { dependencies: new Set(), productsByState, consumedResultsByState: new Map(), subscriptions: [] }

      if (isCurrentStep()) {
        disposeCompletedExecution(currentSideEffectExecution)
        currentSideEffectExecution = execution
        returnedStateSubscription?.unsubscribe()
      }

      /** 只有当前来源的变化可以为节点登记新待办。 */
      function invalidate() {
        if (currentSideEffectExecution === execution)
          options.registerTodoStep(createSideEffectTodoStep(execution))
      }
      // 把本轮执行绑定到宿主作用域
      runWithOwner(options.owner, () => createRoot(
      // 保存释放入口，退出时取消各项订阅
      dispose => {
        execution.dispose = dispose
        onCleanup(() => unsubscribeAll(execution.subscriptions))
        createEffect(() => resolveStateEffect(execution, invalidate), {
          // 清除旧输入记录，让原生依赖的变化触发重算
          effect: didEvaluate => {
            if (!didEvaluate) {
              // Props 等 Solid 依赖已变，即使 State 没变也要重算。
              execution.consumedResultsByState.clear()
              invalidate()
            }
          },
          // 记录执行错误并通知读取者
          error: error => {
            execution.outcome = { error }
            options.notify()
          },
        }, { defer: true })
      }))
      return execution
    }

    /**
     * 读取计算结果。遇到等待信号或错误就原样抛出。
     * @param execution - 本次计算的记录
     * @returns 成功结果，等待或失败时抛出原异常
     */
    function readExecutionOutcome(execution: ExecutionRecord) {
      if (isWaitingForRead(execution)) options.observeTodoSteps()

      /** 本次计算结果。 */
      const result = execution.outcome!
      if ('error' in result) throw result.error
      return result
    }

    /**
     * 能复用上次结果就直接读，否则执行计算。
     * @returns 当前可用的执行结果
     */
    function readCurrent() {
      if (fullOutcome) return fullOutcome
      prefixExecution ??= readInputsAndCheckReuse(previousExecution, productsByState) ? previousExecution : execute()
      previousExecution = undefined
      return readExecutionOutcome(prefixExecution)
    }

    /**
     * 保存完整输入的原始结果，释放已退出的观察，不影响旧切片。
     * @param execution - 输入全部就绪后的执行记录
     * @returns 本步固定的最终结果
     */
    function completeStep(execution: ExecutionRecord) {
      fullOutcome = readExecutionOutcome(execution)
      previousExecution = undefined
      productsByState.clear()
      if (prefixExecution && prefixExecution !== execution && prefixExecution !== currentSideEffectExecution) prefixExecution.dispose?.()
      if (execution !== currentSideEffectExecution) execution.dispose?.()
      return fullOutcome
    }

    /**
     * 等本轮选定的输入全部就绪，再决定是否需要重算。
     * @returns 最终结果（等本轮输入全部就绪）
     * @example
     * // 来源同步返回 3，所有输入都已就绪。
     * const first = readOutcome() // { value: 3 }
     * readOutcome() === first // true
     */
    function readOutcome(): NonNullable<TodoStep['outcome']> {
      if (fullOutcome) return fullOutcome
      try {
        readCurrent()
      } catch (error) {
        if (!(error instanceof NotReadyError) || prefixExecution?.stateWaitingError !== error) throw error
      }
      if (!readFullOutcome && productsByState.values().every(product => product.finished)) return completeStep(prefixExecution!)
      readFullOutcome ??= runWithOwner(null,
        // 为整批输入建立共享的完成结果
        () => createSignal(
        // 等所有输入就绪，再复用整批结果
        () => {
        if (fullOutcome) return fullOutcome
        /** 等本轮选定的输入全部就绪。 */
        for (const product of productsByState.values()) product.read()
        if (prefixExecution && isWaitingForRead(prefixExecution) && !isWaitingForState(prefixExecution)) {
          options.observeTodoSteps()
          return readExecutionOutcome(prefixExecution)
        }
        fullExecution ??= readInputsAndCheckReuse(prefixExecution, productsByState) ? prefixExecution : execute()
        /** 本轮共用的最终结果。 */
        const result = completeStep(fullExecution)
        options.notify()
        return result
      }, { lazy: true })[0])
      return readFullOutcome()
    }

    return { readCurrent, readOutcome }
  }

  /**
   * 读取本轮指定的输入并跟踪变化。
   * @param state - 要跟踪的 State
   * @returns 本次读到的值
   */
  function readInputValue(state: StateCore) {
    return readTrackedStateResult(state)!.value
  }

  /**
   * 读取参数。指定输入时只追踪这些输入，转换函数里读到的值不参与追踪。
   * @returns 来源或映射结果，未指定输入时保留来源函数的依赖追踪
   */
  function readSideEffect() {
    if (!inputStates) return isFunction(sideEffect) ? sideEffect() : sideEffect

    /** 单项直接传值，元组按声明顺序传值。 */
    const input = Array.isArray(stateInput) ? inputStates.map(readInputValue) : readInputValue(inputStates[0])
    return !isState(sideEffect) && isFunction(sideEffect) ? untrackStateReads(() => sideEffect(input)) : input
  }

  /**
   * 登记一次计算。来源函数返回 State 时，跟随它更新，不重复调用来源函数。
   * @param previousExecution - 按上次依赖选取本轮输入，尝试复用结果
   * @returns 来源步骤（首次读取才计算）
   * @example
   * // 来源是 () => 42。
   * const step = createSideEffectTodoStep() // 此时还没调用来源
   * step.readCurrent?.() // { value: 42 }
   */
  function createSideEffectTodoStep(previousExecution?: ExecutionRecord): TodoStep {
    /** 最近一次返回的 State 及其独立读取。 */
    let returnedState: StateCore | undefined

    /** 当前返回值所对应的共享步骤。 */
    let returnedTodoStep: TodoStep | undefined

    /** 已知输入先固定下来，其他输入读到时再补。 */
    const productsByState = new Map<StateCore, StateProduct>()
    if (inputStates) inputStates.forEach(state => productsByState.set(state, state._getReadProduct()))
    previousExecution?.dependencies.forEach(state => {
      if (!productsByState.has(state)) productsByState.set(state, state._getReadProduct())
    })

    /** 本轮读取入口。读取时切换来源和返回值的订阅。 */
    const sideEffectReaders = createSideEffectReaders(productsByState, previousExecution, () => currentSideEffectStep === step)

    /**
     * 跟随返回的 State。同一个 State 复用原来的读取步骤，换了就新建。
     * @param result - 本轮计算结果或错误
     * @returns 读取步骤（出错或没返回 State 时为 undefined）
     */
    function getOrCreateReturnedStateStep(result: NonNullable<TodoStep['outcome']>) {
      if ('error' in result || !isState(result.value)) return undefined
      if (returnedState !== result.value) {
        returnedState = result.value
        returnedTodoStep = createReturnedStateTodoStep(result.value, currentSideEffectStep === step)
      }
      return returnedTodoStep
    }

    /** 本轮要登记的读取步骤。 */
    const step: TodoStep = {
      absolute: true,
      run: readSideEffect,
      // 用当前输入计算。若返回 State，上层可通过 product 读取这次更新
      readCurrent() {
        /** 本步已经成功的同步结果。 */
        const result = sideEffectReaders.readCurrent()
        return getOrCreateReturnedStateStep(result)?.readCurrent!() ?? result
      },

      // 等本轮输入就绪再计算。若返回 State，由上层继续读取它的结果
      readOutcome() {
        /** 本轮的完整结果。 */
        const result = sideEffectReaders.readOutcome()
        return getOrCreateReturnedStateStep(result)?.readOutcome!() ?? result
      },
    }
    currentSideEffectStep = step
    return step
  }

  /**
   * 固定这次要读的 State 结果。后续更新不会改动已交出的切片。
   * @param state - 固定读取这个节点的当前结果
   * @param follow - 是否订阅后续更新（默认订阅）
   * @returns 读取步骤（共用同一份结果）
   * @example
   * const count = createState(1)
   * const step = createReturnedStateTodoStep(count, false)
   * count.set(2)
   * const result = step.readOutcome?.()
   * if (result && 'value' in result) result.product?.readCurrent().value // 1，仍是写入前的值
   */
  function createReturnedStateTodoStep(state: StateCore, follow = true): TodoStep {
    /** 本次选定的上游更新，读取当前值和完整切片时共用。 */
    const outcome = { value: state, product: state._getReadProduct() }

    if (follow) {
      /** 建立跟随时的 sideEffect 步骤；后登记的步骤可切换返回值。 */
      const sideEffectStepAtSubscription = currentSideEffectStep
      if (!returnedStateSubscription && options.owner)
        runWithOwner(options.owner, () => onCleanup(() => returnedStateSubscription?.unsubscribe()))
      returnedStateSubscription?.unsubscribe()
      returnedStateSubscription = state._onTodoStepsChanged(
      // 只通知订阅后新产生的步骤
      () => {
        if (!currentSideEffectStep || currentSideEffectStep === sideEffectStepAtSubscription)
          options.registerTodoStep(createReturnedStateTodoStep(state, false))
      })
    }

    /**
     * 让两种读法都拿到本次更新的结果。
     * @returns 返回的 State 和本次更新对应的读取入口
     */
    const read = () => outcome
    return { absolute: true, run: () => state, readCurrent: read, readOutcome: read }
  }

  /** 本地覆盖后，旧切片仍能求值，只有新登记的来源步骤可以接管订阅。 */
  function releaseSideEffectStep() {
    currentSideEffectStep = undefined
  }

  return { computeResult, createSideEffectTodoStep, createReturnedStateTodoStep, releaseSideEffectStep }
}

/**
 * 在依赖替换或作用域退出时解除本轮订阅。
 * @param subscriptions - 按订阅顺序保存的依赖
 */
function unsubscribeAll(subscriptions: Subscription[]) {
  subscriptions.forEach(subscription => subscription.unsubscribe())
}

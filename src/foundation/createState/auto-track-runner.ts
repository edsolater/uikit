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

/** 一次求值中的依赖读取，记录到同一个 Solid 观察者。 */
type ReadWave = {
  /** 这次求值的原生观察者。 */
  observer: ReturnType<typeof getObserver>

  /** 本次实际读取的 State。 */
  dependencies: Set<StateCore>

  /** 来源求值保存实际读到的输入，构造求值只登记依赖。 */
  execution?: ExecutionRecord

  /** State 读取产生的原始等待信号，用于识别传播到求值边界的异常。 */
  stateWaitingError?: NotReadyError
}

/** 当前同步求值的读取记录。 */
let activeReadWave: ReadWave | undefined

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
 * runWithReadWave(() => readTrackedStateResult(count), {
 *   observer: getObserver(),
 *   dependencies: new Set(),
 * }) // { value: 2 }
 */
export function readTrackedStateResult(state: StateCore): CompletedResult | undefined {
  /** 读取上游可能启动另一轮求值，结果仍记在进入时的读取波。 */
  const wave = activeReadWave
  if (!wave || wave.observer !== getObserver()) return undefined
  wave.dependencies.add(state)

  /** 本轮已固定的读取入口，构造求值可直接读取当前入口。 */
  const products = wave.execution?.productsByState
  const product = products?.get(state) ?? state._getReadProduct()
  products?.set(state, product)
  try {
    /** 本次读取的结果对象，val 取其中的值。 */
    const result = runWithOwner(null, () => untrack(product.readCurrent))
    wave.execution?.consumedResultsByState.set(state, result)
    return result
  } catch (error) {
    if (error instanceof NotReadyError) wave.stateWaitingError = error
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

  /** 当前依赖的同步通知订阅。 */
  subscriptions: Subscription[]

  /** 本次返回结果或抛出的错误。 */
  outcome?: ExecutionOutcome

  /** 本次原生等待与追踪的清理入口。 */
  dispose?: () => void
}

/** 一次求值的结果。等待来源决定择取已固定 State 还是交给 Solid 恢复。 */
type ExecutionOutcome =
  | (CompletedResult & { waiting?: never })
  | {
      /** 求值抛出的原始异常或等待信号。 */
      error: unknown

      /** 有值时仍在等待，缺省为业务异常。 */
      waiting?: 'state' | 'solid'
    }

/**
 * 退出当前执行时释放观察。State 等待由已固定的产物恢复，原生等待仍需要原来的观察者。
 * @param execution - 要清理的执行记录，没有结果时跳过
 */
function releaseObservation(execution?: ExecutionRecord) {
  if (execution?.outcome && execution.outcome.waiting !== 'solid') execution.dispose?.()
}

/**
 * 用本轮输入计算，记下读过哪些 State。
 * @param run - 本轮计算
 * @param wave - 记录观察者、实际读到的输入和等待原因
 * @returns 本轮计算结果
 */
function runWithReadWave<T>(run: () => T, wave: ReadWave): T {
  /** 嵌套读取结束后的外层语境。 */
  const parent = activeReadWave
  activeReadWave = wave
  try {
    return run()
  } finally {
    activeReadWave = parent
  }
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
 * 创建时执行 compute 函数，首次读取时才执行 sideEffect 函数。
 * @param options - 来源、作用域及宿主通知接口
 * @returns 初始计算结果和创建读取步骤的方法
 * @example
 * // options 提供作用域和更新通知
 * const runner = createAutoTrackRunner({ ...options, compute: () => 2, sideEffect: () => 3 })
 * runner.computeResult // 2
 * const step = runner.createSideEffectTodoStep()
 * if ('readCurrent' in step) step.readCurrent() // { value: 3 }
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
    ? untrack(() => runWithReadWave(compute, { observer: getObserver(), dependencies: fixedDependencies }))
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
    if (execution !== currentSideEffectExecution) return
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
  function evaluateWithDependencies(execution: ExecutionRecord, invalidate: () => void): ExecutionOutcome {
    execution.dependencies.clear()
    execution.consumedResultsByState.clear()

    /** 本次求值读取的依赖及等待信号。 */
    const wave: ReadWave = { observer: getObserver(), dependencies: execution.dependencies, execution }
    /** 本次计算结果。 */
    let outcome: ExecutionOutcome
    try {
      outcome = { value: runWithReadWave(readSideEffect, wave) }
    } catch (error) {
      outcome = {
        error,
        waiting: error instanceof NotReadyError ? (wave.stateWaitingError === error ? 'state' : 'solid') : undefined,
      }
    }
    replaceSubscriptions(execution, invalidate)
    return outcome
  }

  /**
   * 尝试取得同步结果。成功后再收到依赖通知，只标记结果失效。
   * @param execution - 保存本轮结果
   * @param invalidate - 通知宿主重新计算（动态依赖变化时）
   * @returns 本轮是否实际求值
   */
  function resolveStateEffect(execution: ExecutionRecord, invalidate: () => void): boolean {
    if (execution.outcome && !execution.outcome.waiting) return false

    /** 是否续接上次被 NotReady 阻挡的读取。 */
    const isResuming = Boolean(execution.outcome)
    execution.outcome = evaluateWithDependencies(execution, invalidate)
    if (execution.outcome.waiting === 'solid') throw execution.outcome.error
    if (isResuming) options.notify()
    return true
  }

  /**
   * 先读当前可用的结果。等输入就绪后，能复用上次计算就不重算。
   * @param productsByState - 当前步骤选定的输入
   * @param previousExecution - 尝试复用上次结果
   * @param isCurrentStep - 检查宿主是否仍在跟随这一步
   * @returns readCurrent 取当前结果，readOutcome 等当前分支的完整结果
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
    let stepExecution: ExecutionRecord | undefined

    /** 当前分支的最终结果，所有读取共用。 */
    let fullOutcome: CompletedResult | undefined

    /** 续接当前分支的 Solid 读取函数。 */
    let readFullOutcome: Accessor<CompletedResult> | undefined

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
        releaseObservation(currentSideEffectExecution)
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
        // 宿主退出和本次读取完成都可能结束观察，只释放一次。
        onCleanup(() => {
          execution.dispose = undefined
          unsubscribeAll(execution.subscriptions)
        })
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
      /** 本次计算结果。 */
      const result = execution.outcome!
      if (result.waiting) options.observeTodoSteps()
      if ('error' in result) throw result.error
      return result
    }

    /**
     * 取得本步求值记录。输入未变时沿用上次成功记录。
     * @returns 供当前读取和完整读取共享的执行记录
     */
    function getExecution() {
      if (stepExecution) return stepExecution
      stepExecution = readInputsAndCheckReuse(previousExecution, productsByState) ? previousExecution : execute()
      previousExecution = undefined
      return stepExecution
    }

    /**
     * 读取选定输入当前能算出的结果。
     * @returns 当前可用结果，尚无结果时传播原始等待或异常
     */
    function readCurrent() {
      return fullOutcome ?? readExecutionOutcome(getExecution())
    }

    /**
     * 保存当前分支的最终结果，释放已退出的观察，不影响旧切片。
     * @param execution - 产生最终结果的执行记录
     * @returns 本步固定的最终结果
     */
    function completeStep(execution: ExecutionRecord) {
      fullOutcome = readExecutionOutcome(execution)
      productsByState.clear()
      if (execution !== currentSideEffectExecution) execution.dispose?.()
      return fullOutcome
    }

    /**
     * 按读取顺序核对本次实际使用的输入。前项变化可能使后面的分支退出。
     * @param execution - 需要验证的计算结果及其依赖
     * @returns 已消费的结果仍然有效时返回 true，尚未完成的读取会抛出等待信号
     * @example
     * acceptsInputs(execution) // 未读取的旧分支不会阻塞本次结果
     */
    function acceptsInputs(execution: ExecutionRecord) {
      // 业务异常和原生等待由读取端交付，不能重放业务函数。
      const outcome = execution.outcome!
      if ('error' in outcome && outcome.waiting !== 'state') return true
      let unchanged = !outcome.waiting
      for (const state of inputStates ?? execution.dependencies) {
        /** 固定引用供旧切片恢复，单纯登记的依赖没有读取产物。 */
        const product = productsByState.get(state)
        if (!product) continue
        const result = product.read()
        const consumed = execution.consumedResultsByState.get(state)
        if (!consumed || consumed === result) continue
        if (!inputStates) return false
        unchanged = false
      }
      return unchanged
    }

    /**
     * 从上次等待的位置继续，重算后重新核对本轮新读到的输入。
     * @returns 当前切片的完整结果
     * @example
     * readComplete() // 先等选择条件，再等该分支实际消费的来源
     */
    function readComplete() {
      if (fullOutcome) return fullOutcome
      while (!acceptsInputs(stepExecution!)) {
        /** 已经消费完这一步的旧输入，后续重试由新记录接管。 */
        const previous = stepExecution!
        stepExecution = execute()
        if (previous !== currentSideEffectExecution) previous.dispose?.()
        if (!stepExecution.outcome?.waiting) options.notify()
      }
      return completeStep(stepExecution!)
    }

    /**
     * 按依赖顺序核对输入。动态分支变化时立即重算，跳过已退出的来源。
     * @returns 当前分支的最终结果，失败时抛出原错误
     * @example
     * // 来源同步返回 3，所有输入都已就绪。
     * const first = readOutcome() // { value: 3 }
     * readOutcome() === first // true
     */
    function readOutcome(): CompletedResult {
      if (fullOutcome) return fullOutcome
      /** 先求值，闭包通过这次实际读取确定后续要等待的输入。 */
      const execution = getExecution()
      const outcome = execution.outcome!
      if (outcome.waiting === 'state') options.observeTodoSteps()
      else if ('error' in outcome) return readExecutionOutcome(execution)
      else if (!readFullOutcome &&
        execution.dependencies.values().every(state => productsByState.get(state)?.finished !== false))
        return completeStep(execution)
      readFullOutcome ??= runWithOwner(null, () => createSignal(readComplete, { lazy: true })[0])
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
   * if ('readCurrent' in step) step.readCurrent() // { value: 42 }
   */
  function createSideEffectTodoStep(previousExecution?: ExecutionRecord): TodoStep {
    /** 最近一次返回的 State 和固定的工作，供两种读法共享。 */
    let returnedOutcome: ReturnType<typeof captureReturnedState> | undefined

    /** 已知输入先固定下来，其他输入读到时再补。 */
    const productsByState = new Map<StateCore, StateProduct>()
    if (inputStates) inputStates.forEach(state => productsByState.set(state, state._getReadProduct()))
    previousExecution?.dependencies.forEach(state => {
      if (!productsByState.has(state)) productsByState.set(state, state._getReadProduct())
    })

    /** 本轮读取入口。读取时切换来源和返回值的订阅。 */
    const sideEffectReaders = createSideEffectReaders(productsByState, previousExecution, () => currentSideEffectStep === step)

    /**
     * 来源返回 State 时跟随该节点，并为两种读法固定同一批工作。
     * @param result - 本轮求值成功的原始结果
     * @returns 可直接消费的结果，返回 State 时附上已选中的工作
     */
    function followReturnedState(result: CompletedResult) {
      if (!isState(result.value)) return result
      if (returnedOutcome?.value !== result.value)
        returnedOutcome = captureReturnedState(result.value, currentSideEffectStep === step)
      return returnedOutcome
    }

    /** 本轮要登记的读取步骤。 */
    const step: TodoStep = {
      // 用当前输入计算。若返回 State，上层可通过 product 读取这次更新
      readCurrent() {
        return followReturnedState(sideEffectReaders.readCurrent())
      },

      // 等本轮输入就绪再计算。若返回 State，由上层继续读取它的结果
      readOutcome() {
        return followReturnedState(sideEffectReaders.readOutcome())
      },
    }
    currentSideEffectStep = step
    return step
  }

  /**
   * 固定这次要读的 State 结果。后续更新不会改动已交出的切片。
   * @param state - 固定读取这个节点的当前结果
   * @param follow - 是否订阅后续更新
   * @returns 返回的 State 和当前选中的读取入口
   * @example
   * const count = createState(1)
   * const { product } = captureReturnedState(count, false)
   * count.set(2)
   * product.readCurrent().value // 1
   */
  function captureReturnedState(state: StateCore, follow: boolean) {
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

    return outcome
  }

  /**
   * 将返回 State 的本次更新登记为一步独立工作。
   * @param state - 本轮跟随的节点
   * @param follow - 是否继续监听这个节点的后续更新，默认监听
   * @returns 共用同一批工作引用的当前和完整读取入口
   * @example
   * const count = createState(1)
   * const step = createReturnedStateTodoStep(count, false)
   * count.set(2)
   * if ('readOutcome' in step) step.readOutcome().product?.readCurrent().value // 1
   */
  function createReturnedStateTodoStep(state: StateCore, follow = true): TodoStep {
    /** 本步交付已经选中的上游工作。 */
    const outcome = captureReturnedState(state, follow)
    // 两种读法共用本次选好的上游工作。
    const read = () => outcome
    return { readCurrent: read, readOutcome: read }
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

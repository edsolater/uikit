/**
 * 管理 State 的当前值和待处理的更新。同步读取与切片共享已完成的计算，后续写入不改变旧切片。
 */
import { EventEmitter, isFunction, LazyPromise } from '@edsolater/fnkit'
import {
  createSignal,
  action,
  affects,
  latest,
  getObserver,
  getOwner,
  isEqual,
  onCleanup,
  NotReadyError,
  resolve,
  runWithOwner,
  untrack,
  type Accessor,
  type MemoOptions,
  type Setter,
  type SignalOptions,
} from 'solid-js'
import { val } from './tools/val'
import { isPromiseLike } from './promise-like'
import type { Source } from './source'
import { createTodoStepsManager, includesTodoStepsManager, type TodoStepsManager, type TodoStep, type StateProduct, type CompletedResult } from './state-steps'
import { createAutoTrackRunner, collectStateDependency, readTrackedStateResult } from './auto-track-runner'

/**
 * 判断能否按 State 读取。
 * @param value - 待检查的值
 * @returns 属于 StateCore 实例时为 true
 */
export function isState(value: unknown): value is StateCore {
  return value instanceof StateCore
}

/** 配置调试名称、相等判断和写入作用域。 */
export type StateSolidjsOptions<T> = Pick<MemoOptions<T>, 'name' | 'equals'> & Pick<SignalOptions<T>, 'ownedWrite'>

/** 标记尚无完成值，区别于已完成的 undefined。 */
const unsettled = Symbol('state-unsettled')

/** 本次观察结束前，向 Solid 标记队列仍有未完成的工作。 */
const markQueuePending = action(
// 跟踪队列变化并等待本轮观察完成
function* (queue: Accessor<unknown>, observation: Promise<void>) {
  affects(queue)
  yield observation
})

/** 实例的构造取值、读取来源和完成通知。 */
type StateConstructorOptions = StateSolidjsOptions<any> & {
  /** 普通值直接持有；函数与 State 输入等待读取。 */
  sideEffect: unknown
  /** 只包装来源时，推迟创建计算与写入设施。 */
  lazy?: boolean
  /** 动态来源在写入时选取当前的共享节点。 */
  writeThrough?: boolean
  /**
   * 写入后通知调用方。
   */
  afterWrite?: () => void

  /** 初始化时执行一次函数。传 State 时，每次读取都用本轮选定的值。 */
  compute?: Accessor<unknown> | StateCore | readonly StateCore[]

  /**
   * 当前值被替换时，依次传入旧值和新值。
   * @param previous - 替换前的值
   * @param current - 替换后的值
   */
  onValueChange?: (previous: any, current: any) => void
}

/**
 * 保存当前值，读取时按顺序执行更新。切片只处理创建时选中的那批更新。
 */
export class StateCore<T = any> implements PromiseLike<T> {
  /** 完成值的调试名称、相等规则与变更回调。 */
  #valueOptions!: Pick<StateConstructorOptions, 'name' | 'equals' | 'onValueChange'>

  /** 创建时的 Solid 作用域。 */
  #owner = getOwner()

  /** 当前完成值；unsettled 表示尚无完成值，undefined 是有效值。 */
  #current: T | typeof unsettled = unsettled

  /** 共享的结果对象。下游按引用判断是否需要重算。 */
  #completedResult: CompletedResult | undefined

  /** 当前这批更新的执行进度和读取入口。 */
  #todoStepsManager: TodoStepsManager | undefined

  /** 下次读取时要处理的更新，见 {@link TodoStep}。 */
  #todoSteps!: TodoStep[]

  /** 步骤队列的原生通知读端，与 #todoSteps 共享数组。 */
  #getTodoSteps!: Accessor<TodoStep[]>

  /** 步骤队列的原生写端，与 #todoSteps 共享数组。 */
  #setTodoSteps!: Setter<TodoStep[]>

  /** compute 与 sideEffect 的执行及依赖追踪器。 */
  #autoTrackRunner: ReturnType<typeof createAutoTrackRunner> | undefined

  /** 轻量包装只保存构造输入，普通 State 创建时就完成初始化。 */
  #pending?: StateConstructorOptions
  /** 可切换的来源需要区分本地写入和对共享 State 的写入。 */
  #binding?: {
    /**
     * 读取当前值。
     * @returns 本次读取的结果
     */
    read: () => unknown
    /**
     * 写入后通知调用方。
     */
    afterWrite?: () => void
    local?: boolean
    changed?: [Accessor<boolean>, Setter<boolean>]
  }

  /**
   * 在创建 State 的作用域里启动延迟初始化。
   * @param options - 创建时保存的初始化选项
   */
  #start(options: StateConstructorOptions) {
    this.#pending = undefined
    runWithOwner(this.#owner, () => this.#initialize(options))
  }

  /**
   * 初始化时执行一次 compute 函数。开启 lazy 后推迟初始化，函数来源等到读取时才执行。
   * @param options - 构造输入、读取来源与更新策略
   */
  constructor(options: StateConstructorOptions) {
    if (options.lazy) {
      this.#pending = options
      if (options.writeThrough) {
        this.#binding = { read: options.sideEffect as () => unknown, afterWrite: options.afterWrite }
      }
    } else this.#initialize(options)
  }

  /**
   * 初始化队列，直接保存普通值，把需要计算的来源留到读取时处理。
   * @param options - 当前节点的构造配置
   * @example
   * // 在构造器内初始化一次
   * this.#initialize({ sideEffect: 3 })
   * this._read() // 3
   */
  #initialize(options: StateConstructorOptions) {
    this.#valueOptions = { name: options.name, equals: options.equals, onValueChange: options.onValueChange }
    this.#todoSteps = []
    ;[this.#getTodoSteps, this.#setTodoSteps] = createSignal(this.#todoSteps, {
      equals: false,
      ownedWrite: options.ownedWrite,
    })

    /** 读取时用到的 State、State 数组或函数。 */
    const needsSideEffectExecution =
      isState(options.sideEffect) ||
      isFunction(options.sideEffect) ||
      (Array.isArray(options.sideEffect) && options.sideEffect.every(isState))
    if (needsSideEffectExecution || options.compute)
      this.#autoTrackRunner = this.#createAutoTrackRunner(options.sideEffect, options.compute)
    if (!isState(options.compute) && isFunction(options.compute)) {
      /** 初始化结果（可能还没就绪）。 */
      const computed = this.#autoTrackRunner!.computeResult
      if (isPromiseLike(computed))
        this.#todoStepsManager = this.#createTodoStepsManager([{ outcome: { value: computed } }])
      else this.#current = computed as T
    }
    if (needsSideEffectExecution)
      this.#todoSteps.push(this.#autoTrackRunner!.createSideEffectTodoStep())
    else if (isPromiseLike(options.sideEffect))
      this.#todoStepsManager = this.#createTodoStepsManager([{ outcome: { value: options.sideEffect } }], this.#todoStepsManager)
    else {
      this.#current = options.sideEffect as T
      this.#todoStepsManager = undefined
    }
  }

  /**
   * 向动态来源转发写入；当前来源是普通值时先接通上游，再由本地接管。
   * @param dispatch - 本次写入指令
   * @returns 已转发时为真，本节点无需再排队
   * @example
   * // 当前来源为共享 State 时，写入直接落在共享节点。
   * this.#dispatchBinding(1) // true
   */
  #dispatchBinding(dispatch: Source<T> | ((previous: T) => Source<T>)): boolean {
    const binding = this.#binding
    if (!binding) return false
    const target = untrack(binding.read)
    if (isState(target)) {
      // 只转发通过本节点发出的有效指令，外部独立写入不触发本地订阅。
      let written = false
      if (!this.#subscriber) target.set(dispatch)
      else {
        const subscription = target.subscribe(() => { written = true })
        try { target.set(dispatch) }
        finally { subscription.unsubscribe() }
      }
      binding.afterWrite?.()
      if (written) this.#subscriber?.emit('localDispatch', [this.accessor])
      return true
    }
    if (!binding.local) {
      // 首次覆盖前接通动态来源，后续上游变化仍能重新提供值。
      try { untrack(() => this.collapse()) }
      catch (error) { if (!(error instanceof NotReadyError)) throw error }
      binding.local = true
      binding.changed?.[1](true)
    }
    return false
  }

  /**
   * 写入新值或排队更新。普通值直接覆盖，传函数等到读取时再算，传 State 则跟随它。
   * 传入 Promise 时，等待期间仍能读取已有结果。
   * @param dispatch - 提供新值或更新函数（要存函数本身，用 () => fn）
   * @returns 当前节点，可继续写入
   * @example
   * const count = createState(1)
   * count.set(n => n + 1).set(n => n * 3)
   * val(count) // 6
   */
  set(dispatch: Source<T> | ((previous: T) => Source<T>)): this {
    if (this.#dispatchBinding(dispatch)) return this
    if (this.#pending) this.#start(this.#pending)
    if (isState(dispatch)) {
      // 首次需要跟踪时创建计算器
      this.#setTodoSteps(todoSteps => {
        this.#autoTrackRunner ??= this.#createAutoTrackRunner(undefined)
        this.#autoTrackRunner.releaseSideEffectStep()
        this.#todoStepsManager = this.#createTodoStepsManager([
          this.#autoTrackRunner.createReturnedStateTodoStep(dispatch),
        ])
        todoSteps.length = 0
        return todoSteps
      })
    } else if (isFunction(dispatch)) {
      // 把更新函数排到已有步骤之后
      this.#setTodoSteps(todoSteps => {
        todoSteps.push({ run: dispatch as (previous: T) => Source<T> })
        return todoSteps
      })
    } else if (isPromiseLike(dispatch)) {
      // 将待办步骤交给本批更新管理器
      this.#setTodoSteps(todoSteps => {
        this.#todoStepsManager = this.#createTodoStepsManager(
          [{ outcome: { value: dispatch } }],
          this.#takeQueuedTodoSteps(),
          () => this.#autoTrackRunner?.releaseSideEffectStep(),
        )
        return todoSteps
      })
    } else if (!this.#replaceValue(dispatch)) {
      this.#binding?.afterWrite?.()
      return this
    }
    this.#subscriber?.emit('todoStepsChanged', [])
    this.#binding?.afterWrite?.()
    this.#subscriber?.emit('localDispatch', [this.accessor])
    return this
  }

  /**
   * 用普通值接管队列。有待办时即使值相同也要撤销旧步骤。
   * @param value - 要写入的值
   * @returns 本次是否替换了当前值或待办
   * @example
   * // 当前值为 1 且队列为空。
   * this.#replaceValue(1) // false
   */
  #replaceValue(value: CompletedResult['value']): boolean {
    const pending = this.#todoSteps.length > 0 || this.#todoStepsManager?.finished === false
    if (!pending && this.#current !== unsettled && this.#valuesEqual(this.#current, value)) return false
    // 释放旧步骤并替换当前批次
    this.#setTodoSteps(todoSteps => {
      this.#autoTrackRunner?.releaseSideEffectStep()
      this.#todoStepsManager = undefined
      this.#acceptCompletedResult({ value })
      todoSteps.length = 0
      return todoSteps
    })
    return true
  }

  /**
   * 读取当前值。追踪期间沿用本轮选定的输入。
   * @returns 当前完成值，尚无可用值时抛出等待信号
   * @example
   * const count = new StateCore<number>({ sideEffect: 2 })
   * count.set(n => n + 1)
   * count._read() // 3
   */
  _read = (): T => {
    /** 本轮选定的输入，不再读节点的最新值。 */
    const tracked = readTrackedStateResult(this)
    if (tracked) return tracked.value as T
    const binding = this.#binding
    if (binding && !binding.local) {
      // 只订阅首次本地接管。队列完成也会通知，复用它会让普通读者重复计算。
      if (getObserver()) {
        binding.changed ??= runWithOwner(this.#owner, () => createSignal(false))
        binding.changed[0]()
      }
      return val(binding.read()) as T
    }
    if (this.#pending) {
      const input = this.#pending.sideEffect
      if (typeof input !== 'function' && !Array.isArray(input) && !isPromiseLike(input) && !getObserver()) return input as T
      this.#start(this.#pending)
    }
    if (!this.#solidAccessor && !getObserver()) return this.collapse()
    this.#solidAccessor ??= runWithOwner(this.#owner,
    // 按节点配置跟踪最新的完成结果
    () =>
      createSignal<CompletedResult>(() => this.#observeCurrentResult(), {
        name: this.#valueOptions.name,
        equals: (previous, next) => previous === next || Boolean(previous && this.#valuesEqual(previous.value, next.value)),
        lazy: true,
      })[0],
    )
    // 调用 accessor 是为了订阅，val 要读的是当前生效的值。
    this.#solidAccessor()
    return this.#current as T
  }

  /** 数值转换用 Number，其他提示按字符串处理，null 和 undefined 显示为 --。 */
  [Symbol.toPrimitive](hint: string): string | number {
    const value = this._read()
    if (hint === 'number') return Number(value)
    return value == null ? '--' : String(value)
  }

  /**
   * 跟踪本批更新的进度。替换这批更新或停止观察时，清除等待标记。
   * @returns 当前结果（多次读取共享）
   */
  #observeCurrentResult(): CompletedResult {
    latest(this.#getTodoSteps)
    this.collapse()
    if (this.#todoStepsManager) {
      /** 当前观察持有队列标记的期限。 */
      const observation = Promise.withResolvers<void>()
      onCleanup(observation.resolve)
      runWithOwner(null, () => markQueuePending(this.#getTodoSteps, observation.promise))
    }
    return this.#getCompletedResult()
  }

  /** 供 Solid 观察当前完成值。 */
  #solidAccessor: Accessor<CompletedResult> | undefined

  /**
   * 按顺序执行当前能完成的更新，遇到异步步骤就暂停。重复读取不会重跑已完成的步骤。
   * @returns 最近可用的值。还没有可用值时抛出等待信号
   * @example
   * node.collapse() // 异步更新未完成时仍可读到上一次完成值
   */
  collapse(): T {
    /** 本次选定的工作。 */
    const manager = this.#takeQueuedTodoSteps()
    if (!manager) return this.#current as T
    // 首次等待由当前观察者接管，完成后可继续读取。
    if (this.#current === unsettled) return manager.readCurrent().value as T
    try {
      runWithOwner(null, () => untrack(manager.readCurrent))
    } catch (error) {
      if (!(error instanceof NotReadyError)) throw error
    }
    return this.#current as T
  }

  /**
   * 接手新排队的更新。没有新更新时继续上一次的工作。
   * @returns 负责这批更新的管理器，没有未完成的更新时返回 undefined
   */
  #takeQueuedTodoSteps() {
    if (this.#pending) this.#start(this.#pending)
    if (this.#todoSteps.length)
      this.#todoStepsManager = this.#createTodoStepsManager(this.#todoSteps.splice(0), this.#todoStepsManager)
    return this.#todoStepsManager
  }

  /**
   * 为同一批更新提供两种读取方式，取得它们时不执行计算。
   * @returns readCurrent 取当前可用值，read 等整批完成
   */
  _getReadProduct(): StateProduct {
    /** 同步读取与完整读取共享的待办。 */
    const manager = this.#takeQueuedTodoSteps()
    if (manager) return manager

    /** 已无待办时的当前完成值。 */
    const result = this.#getCompletedResult()
    /**
     * 没有待办时，两种读法共用当前结果。
     * @returns 本次读取前已完成的结果
     */
    const read = () => result
    return { readCurrent: read, read, finished: true }
  }

  /**
   * 固定本次初始化要等的结果，调用返回的函数时才读取。
   * @returns 读取函数，后续写入不会改变它选中的结果
   */
  _getCompletionReader() {
    collectStateDependency(this)
    /** 初始化时选定的结果，等待期间不变。 */
    const product = this._getReadProduct()
    return () => product.read().value
  }

  /**
   * 固定当前这批更新。若还有待办，首次 then 或 await 时才开始读取。
   * @returns 等这批更新完成的 Promise，重复读取共享结果，后续写入不影响它
   */
  _slice(): Promise<T> {
    /** 切片持有选中的工作，等待期间的写入不会改选。 */
    const manager = this.#takeQueuedTodoSteps()
    if (manager) return new LazyPromise<T>(deliver =>
      deliver(runWithOwner(null, () => resolve(() => manager.read().value as T))),
    )

    /** 固定当前值，沿用异步交付时机。 */
    const result = this.#getCompletedResult()
    return Promise.resolve().then(() => result.value as T)
  }

  // 每次 await 都等当时的切片
  then: Promise<T>['then'] = (onfulfilled, onrejected) => this._slice().then(onfulfilled, onrejected)

  /**
   * 取得供 Solid 使用的读取函数。
   * @returns 调用时才读取当前值
   */
  get accessor(): Accessor<T> {
    return this._read
  }

  /**
   * 监听直接写入这个 State 的更新。
   * @param callback - 收到读取函数，调用它才取值
   * @returns 订阅对象，调用 unsubscribe 停止监听
   */
  subscribe(callback: (read: Accessor<T>) => void) {
    return this.#getSubscriber().on('localDispatch', callback)
  }

  /**
   * 首次订阅时创建的同步通知器，两个事件独立于 Solid 原生通知。
   * 本地 set：Solid 写端 → todoStepsChanged → localDispatch。
   * 来源登记：Solid 写端 → todoStepsChanged。
   * 异步恢复时只调用 #notifyReactiveConsumers。读取时不发同步事件。
   */
  #subscriber: EventEmitter<{
    /** 本地写入或排队后通知，传入读取函数。没有待处理更新时，直接写入相同值不通知。 */
    localDispatch: [read: Accessor<T>]

    /** 本地写入或登记新来源时通知内部依赖，读取时不通知。 */
    todoStepsChanged: []
  }> | undefined

  /**
   * 为首次公开订阅或内部依赖订阅创建通知器。
   * @returns 当前节点共享的通知器
   */
  #getSubscriber() {
    if (!this.#subscriber) {
      this.#subscriber = new EventEmitter()
      if (this.#owner) runWithOwner(this.#owner, () => onCleanup(() => this.#subscriber?.removeAllListeners()))
    }
    return this.#subscriber
  }

  /**
   * 同步监听本地写入和新来源的登记。一般业务用 subscribe。
   * @param callback - 有新步骤时立即调用
   * @returns 订阅对象，调用 unsubscribe 停止监听
   */
  _onTodoStepsChanged(callback: () => void) {
    return this.#getSubscriber().on('todoStepsChanged', callback)
  }

  /**
   * 追踪 compute 和 sideEffect 的依赖，把后续更新放进队列。
   * @param sideEffect - 提供来源（读取时才计算）
   * @param compute - 构造计算或显式依赖
   * @returns 绑定当前节点的追踪器
   * @example
   * this.#createAutoTrackRunner(sideEffect, compute) // 建立跟踪后续变化的计算器
   */
  #createAutoTrackRunner(sideEffect: unknown, compute?: StateConstructorOptions['compute']) {
    return createAutoTrackRunner({
      sideEffect,
      compute,
      owner: this.#owner,
      observeTodoSteps: this.#getTodoSteps,
      registerTodoStep: todoStep => this.#replaceWithTodoStep(todoStep),
      notify: () => this.#notifyReactiveConsumers(),
    })
  }

  /**
   * 用新来源替换排队中的更新，此时不执行计算。
   * @param todoStep - 下次读取时执行的步骤
   */
  #replaceWithTodoStep(todoStep: TodoStep) {
    this.#todoSteps.length = 0
    this.#todoSteps.push(todoStep)
    this.#notifyReactiveConsumers()
    this.#subscriber?.emit('todoStepsChanged', [])
  }

  /**
   * 通知 Solid 重新读取这个 State。新增更新或异步恢复时调用，不发同步事件。
   */
  #notifyReactiveConsumers() {
    runWithOwner(null, () => this.#setTodoSteps(todoSteps => todoSteps))
  }

  /**
   * 按写入顺序处理这批更新。旧切片仍能读到自己的结果，但不能改写当前值。
   * @param todoSteps - 本批要执行的更新
   * @param previousManager - 上一批更新（用它的结果算新值，等待时也能读到旧值）
   * @param onComplete - 完成后执行（任务仍有效时）
   * @returns 本批更新的读取入口（读取时继续执行）
   */
  #createTodoStepsManager(todoSteps: TodoStep[], previousManager?: TodoStepsManager, onComplete?: () => void) {
    return createTodoStepsManager(todoSteps, this.#current === unsettled ? undefined : this.#getCompletedResult(), {
      owner: this.#owner,
      previousManager,
      completed: manager => this.#completeWork(manager, onComplete),
      // 旧切片只返回自己的结果，不覆盖当前值
      acceptResult: (manager, result) => includesTodoStepsManager(this.#todoStepsManager, manager) ? this.#acceptCompletedResult(result) : result,
    })
  }

  /**
   * 通知 Solid 这批更新已完成。跳过已被替换的任务，保留后续更新。
   * @param manager - 刚完成的这批更新
   * @param onComplete - 先执行回调，再通知消费者
   */
  #completeWork(manager: TodoStepsManager, onComplete?: () => void) {
    if (!includesTodoStepsManager(this.#todoStepsManager, manager)) return
    onComplete?.()
    if (this.#todoStepsManager === manager) this.#todoStepsManager = undefined
    this.#notifyReactiveConsumers()
  }

  /**
   * 复用当前结果，让依赖方能按引用比较。
   * @returns 包含当前完成值的结果对象
   */
  #getCompletedResult(): CompletedResult {
    return this.#completedResult ??= { value: this.#current }
  }

  /**
   * 按 State 的配置比较两次完成值。
   * @param previous - 上次的值
   * @param next - 新算出的值
   * @returns 相等时为 true，关闭比较时始终为 false
   */
  #valuesEqual(previous: unknown, next: unknown) {
    const equals = this.#valueOptions.equals ?? isEqual
    return equals && equals(previous, next)
  }

  /**
   * 比较新旧值。相等就沿用旧值，否则换成新值。
   * 值变了就通知监听者，首次赋值除外。
   * @param result - 本次计算结果
   * @returns 最终采用的结果
   * @example
   * this.#acceptCompletedResult(result) // 值相等时沿用上次结果
   */
  #acceptCompletedResult(result: CompletedResult): CompletedResult {
    if (this.#completedResult === result) return result

    /** 更新前的值。 */
    const previous = this.#current
    if (previous !== unsettled && this.#valuesEqual(previous, result.value)) {
      return this.#completedResult = { value: previous }
    }
    this.#current = result.value as T
    this.#completedResult = result
    if (previous !== unsettled) this.#valueOptions.onValueChange?.(previous, result.value)
    return result
  }
}

/** 即使索引始终存在，业务代码和作用域都释放的节点也应能被回收。 */
let cores: WeakMap<object, StateCore> | undefined

/**
 * 首次读取属性时登记 State，方便 val 直接找到内部实例。
 * @param proxy - 公开给调用方的 State
 * @param core - 实际保存状态的实例
 */
export function registerState(proxy: StateCore, core: StateCore): void {
  cores ??= new WeakMap()
  cores.set(proxy, core)
}

/**
 * 查找 State 对应的内部实例。
 * @param input - 要读取的对象
 * @returns 登记过的实例，尚未登记时为 undefined
 */
export function getStateCore(input: object): StateCore | undefined {
  return cores?.get(input)
}

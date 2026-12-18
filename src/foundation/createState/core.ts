/**
 * State 实例的值与待办管理器。
 *
 * 保存接受值，协调写入、同步读取和完整切片。
 *
 * 让同步读取与异步切片共用同一份状态，后续写入不改动已有切片。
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
 * 判断是否为 State。
 */
export function isState(value: unknown): value is StateCore {
  return value instanceof StateCore
}

/** 配置调试名称、相等判断和写入作用域。 */
export type StateSolidjsOptions<T> = Pick<MemoOptions<T>, 'name' | 'equals'> & Pick<SignalOptions<T>, 'ownedWrite'>

/** 标记尚无完成值，区别于已完成的 undefined。 */
const unsettled = Symbol('state-unsettled')

/** 本次观察结束前，向 Solid 标记队列仍有未完成的工作。 */
const markQueuePending = action(function* (queue: Accessor<unknown>, observation: Promise<void>) {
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
  afterWrite?: () => void

  /** 函数构造时执行一次；State 输入在每次读取工作中选定。 */
  compute?: Accessor<unknown> | StateCore | readonly StateCore[]

  /** 当内部已解析的持有值替换时调用。 */
  onValueChange?: (previous: any, current: any) => void
}

/**
 * 持有接受值与待办，函数更新按需执行，切片续接已选工作。
 */
export class StateCore<T = any> implements PromiseLike<T> {
  /** 完成值的调试名称、相等规则与变更回调。 */
  #valueOptions!: Pick<StateConstructorOptions, 'name' | 'equals' | 'onValueChange'>

  /** 创建时的 Solid 作用域。 */
  #owner = getOwner()

  /** 当前完成值；unsettled 表示尚无完成值，undefined 是有效值。 */
  #current: T | typeof unsettled = unsettled

  /** 供读取波共享的完成产物身份，避免同一步骤被下游重复计算。 */
  #completedResult: CompletedResult | undefined

  /** 本次读取接管的这一批待办的执行管理器。 */
  #todoStepsManager: TodoStepsManager | undefined

  /** 尚未被读取接管的 TodoStep 列表；公约见 {@link TodoStep}。 */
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
    read: () => unknown
    afterWrite?: () => void
    local?: boolean
    changed?: [Accessor<boolean>, Setter<boolean>]
  }

  /** 首次需要队列时保留原创建作用域。 */
  #start(options: StateConstructorOptions) {
    this.#pending = undefined
    runWithOwner(this.#owner, () => this.#initialize(options))
  }

  /**
   * 函数 compute 构造时执行一次；普通 sideEffect 值直接覆盖，函数与 State 等待读取。
   */
  constructor(options: StateConstructorOptions) {
    if (options.lazy) {
      this.#pending = options
      if (options.writeThrough) {
        this.#binding = { read: options.sideEffect as () => unknown, afterWrite: options.afterWrite }
      }
    } else this.#initialize(options)
  }

  #initialize(options: StateConstructorOptions) {
    this.#valueOptions = { name: options.name, equals: options.equals, onValueChange: options.onValueChange }
    this.#todoSteps = []
    ;[this.#getTodoSteps, this.#setTodoSteps] = createSignal(this.#todoSteps, {
      equals: false,
      ownedWrite: options.ownedWrite,
    })

    /** 读取时消费的 State、State 数组或函数。 */
    const needsSideEffectExecution =
      isState(options.sideEffect) ||
      isFunction(options.sideEffect) ||
      (Array.isArray(options.sideEffect) && options.sideEffect.every(isState))
    if (needsSideEffectExecution || options.compute)
      this.#autoTrackRunner = this.#createAutoTrackRunner(options.sideEffect, options.compute)
    if (!isState(options.compute) && isFunction(options.compute)) {
      /** 一次构造结果，可能尚在等待。 */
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
   * 登记本地写入并通知依赖。函数追加待办，直接值在可用时覆盖旧前缀。
   */
  set(dispatch: Source<T> | ((previous: T) => Source<T>)): this {
    const binding = this.#binding
    if (binding) {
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
        return this
      }
      if (!binding.local) {
        // 首次覆盖前接通动态来源，后续上游变化仍能重新提供值。
        try { untrack(() => this.collapse()) }
        catch (error) { if (!(error instanceof NotReadyError)) throw error }
        binding.local = true
        binding.changed?.[1](true)
      }
    }
    if (this.#pending) this.#start(this.#pending)
    if (!isState(dispatch) && isFunction(dispatch)) {
      this.#setTodoSteps(todoSteps => {
        todoSteps.push({ run: dispatch as (previous: T) => Source<T> })
        return todoSteps
      })
    } else if (isState(dispatch)) {
      this.#setTodoSteps(todoSteps => {
        this.#autoTrackRunner ??= this.#createAutoTrackRunner(undefined)
        this.#autoTrackRunner.releaseSideEffectStep()
        this.#todoStepsManager = this.#createTodoStepsManager([
          this.#autoTrackRunner.createReturnedStateTodoStep(dispatch),
        ])
        todoSteps.length = 0
        return todoSteps
      })
    } else if (isPromiseLike(dispatch)) {
      this.#setTodoSteps(todoSteps => {
        this.#todoStepsManager = this.#createTodoStepsManager(
          [{ outcome: { value: dispatch } }],
          this.#takeQueuedTodoSteps(),
          () => this.#autoTrackRunner?.releaseSideEffectStep(),
        )
        return todoSteps
      })
    } else {
      /** 未接管的步骤或尚未完成的当次工作。 */
      const hasPendingUpdates = this.#todoSteps.length > 0 || this.#todoStepsManager?.finished === false

      if (!hasPendingUpdates && this.#current !== unsettled && this.#valuesEqual(this.#current, dispatch)) {
        binding?.afterWrite?.()
        return this
      }
      this.#setTodoSteps(todoSteps => {
        this.#autoTrackRunner?.releaseSideEffectStep()
        this.#todoStepsManager = undefined
        this.#acceptCompletedResult({ value: dispatch })
        todoSteps.length = 0
        return todoSteps
      })
    }
    this.#subscriber?.emit('todoStepsChanged', [])
    binding?.afterWrite?.()
    this.#subscriber?.emit('localDispatch', [this.accessor])
    return this
  }

  /**
   * 供 val 读取同步完成值；读波内部也遵守同一读取语义。
   */
  _read = (): T => {
    /** 当前读波已经选定的输入，不重新查询节点内容。 */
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
    this.#solidAccessor ??= runWithOwner(this.#owner, () =>
      createSignal<CompletedResult>(() => this.#observeCurrentResult(), {
        name: this.#valueOptions.name,
        equals: (previous, next) => previous === next || Boolean(previous && this.#valuesEqual(previous.value, next.value)),
        lazy: true,
      })[0],
    )
    // 读端负责订阅；val 始终交付 State 此刻已接受的值。
    this.#solidAccessor()
    return this.#current as T
  }

  /** 自动转换时读取当前值；字符串空值显示 --，数值转换沿用 Number。 */
  [Symbol.toPrimitive](hint: string): string | number {
    /** 参与依赖追踪的当前值。 */
    const value = this._read()
    if (hint === 'number') return Number(value)
    return value == null ? '--' : String(value)
  }

  /** 观察已完成的前缀，等待标记随本次待办替换或读端销毁而释放。 */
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
   * 执行当前能完成的待办并返回同步值；异步阻挡后续步骤，未就绪时传播原生等待。
   * 可手动推进计算，val 读取时自动调用；重复调用复用已完成的步骤。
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

  /** 接管新待办；队列为空时沿用正在执行的工作。 */
  #takeQueuedTodoSteps() {
    if (this.#pending) this.#start(this.#pending)
    if (this.#todoSteps.length)
      this.#todoStepsManager = this.#createTodoStepsManager(this.#todoSteps.splice(0), this.#todoStepsManager)
    return this.#todoStepsManager
  }

  /**
   * 接管当前待办并取得同步与完整读端，不执行业务计算。
   */
  _getReadProduct(): StateProduct {
    /** 同步读取与完整读取共享的待办。 */
    const manager = this.#takeQueuedTodoSteps()
    if (manager) return manager

    /** 已无待办时的当前完成值。 */
    const result = this.#getCompletedResult()
    /** 两种读取都交付这个已完成的结果。 */
    const read = () => result
    return { readCurrent: read, read, finished: true }
  }

  /**
   * 取得本次完整产物的值读端，供构造计算等待；只选引用，不求值。
   */
  _getCompletionReader() {
    collectStateDependency(this)
    /** 构造计算固定的产物，等待期间不会改选。 */
    const product = this._getReadProduct()
    return () => product.read().value
  }

  /**
   * 固定当下的步骤。首次消费切片时才执行，所有消费者共享结果。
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

  /**
   * 让 await 使用同一次切片协议。
   */
  then: Promise<T>['then'] = (onfulfilled, onrejected) => this._slice().then(onfulfilled, onrejected)

  /**
   * 供 Solid accessor 使用；取得读端不求值。
   */
  get accessor(): Accessor<T> {
    return this._read
  }

  /**
   * 监听成立的本地写入，回调拿到惰性读端；订阅可取消。
   */
  subscribe(callback: (read: Accessor<T>) => void) {
    return this.#getSubscriber().on('localDispatch', callback)
  }

  /**
   * 首次订阅时创建的同步通知器，两个事件独立于 Solid 原生通知。
   * 本地 set：Solid 写端 → todoStepsChanged → localDispatch。
   * 来源登记：Solid 写端 → todoStepsChanged。
   * 异步恢复：#notifyReactiveConsumers；读取消费不发布同步事件。
   */
  #subscriber: EventEmitter<{
    /** 成立的本地 set 及其惰性读端，不仅限于完成值变化。 */
    localDispatch: [read: Accessor<T>]

    /** 本地写入或来源登记，通知内部依赖登记下一步；读取消费不触发。 */
    todoStepsChanged: []
  }> | undefined

  /**
   * 为首次公开订阅或内部依赖订阅创建通知器。
   */
  #getSubscriber() {
    if (!this.#subscriber) {
      this.#subscriber = new EventEmitter()
      if (this.#owner) runWithOwner(this.#owner, () => onCleanup(() => this.#subscriber?.removeAllListeners()))
    }
    return this.#subscriber
  }

  /**
   * 供内部依赖同步监听本地写入或来源登记，返回可取消的订阅。
   * 一般业务通过 subscribe 监听本地写入。
   */
  _onTodoStepsChanged(callback: () => void) {
    return this.#getSubscriber().on('todoStepsChanged', callback)
  }

  /**
   * 创建 compute 与 sideEffect 的执行及依赖追踪器，接入队列和完成通知。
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
   * 登记来源待办；这里只替换列表，不执行业务。
   */
  #replaceWithTodoStep(todoStep: TodoStep) {
    this.#todoSteps.length = 0
    this.#todoSteps.push(todoStep)
    this.#notifyReactiveConsumers()
    this.#subscriber?.emit('todoStepsChanged', [])
  }

  /**
   * 让 Solid 消费者重新读取本 State，待办登记或异步恢复均可通知，不发布同步事件。
   */
  #notifyReactiveConsumers() {
    runWithOwner(null, () => this.#setTodoSteps(todoSteps => todoSteps))
  }

  /**
   * 接管待办并接续旧工作，仅将仍属本 State 的结果交给接受规则。
   */
  #createTodoStepsManager(todoSteps: TodoStep[], previousManager?: TodoStepsManager, onComplete?: () => void) {
    return createTodoStepsManager(todoSteps, this.#current === unsettled ? undefined : this.#getCompletedResult(), {
      owner: this.#owner,
      previousManager,
      completed: manager => this.#completeWork(manager, onComplete),
      /** 旧切片独立交付，仅当前工作可以改写本节点的值。 */
      acceptResult: (manager, result) => includesTodoStepsManager(this.#todoStepsManager, manager) ? this.#acceptCompletedResult(result) : result,
    })
  }

  /** 发布仍属于本节点的完成进度，保留排在它之后的步骤。 */
  #completeWork(manager: TodoStepsManager, onComplete?: () => void) {
    if (!includesTodoStepsManager(this.#todoStepsManager, manager)) return
    onComplete?.()
    if (this.#todoStepsManager === manager) this.#todoStepsManager = undefined
    this.#notifyReactiveConsumers()
  }

  /** 为当前值复用同一完成产物，供依赖核对本次计算身份。 */
  #getCompletedResult(): CompletedResult {
    return this.#completedResult ??= { value: this.#current }
  }

  /** 按 State 的配置判定两次完成值是否相等。 */
  #valuesEqual(previous: unknown, next: unknown) {
    const equals = this.#valueOptions.equals ?? isEqual
    return equals && equals(previous, next)
  }

  /**
   * 按相等规则接受完成值，返回本 State 接受的产物。
   */
  #acceptCompletedResult(result: CompletedResult): CompletedResult {
    if (this.#completedResult === result) return result

    /** 替换前已经接受的成功产物。 */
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
 * 登记公开 State 对应的 Core，供 val 后续取值时直接查找。
 * 代理在首次读取属性时调用，让创建后从未使用的节点省去登记成本。
 */
export function registerState(proxy: StateCore, core: StateCore): void {
  cores ??= new WeakMap()
  cores.set(proxy, core)
}

/**
 * 返回已登记 State 对应的 Core，未找到时返回 undefined。
 * 首次读取的 State 和其他来源都可能没有记录，仍由 val 按来源类型读取。
 */
export function getStateCore(input: object): StateCore | undefined {
  return cores?.get(input)
}

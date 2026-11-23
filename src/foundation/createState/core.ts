/** 管理 State 的完成值、惰性更新和切片等待；待办公约见 {@link TodoStep}。 */
import { EventEmitter, isFunction } from '@edsolater/fnkit'
import {
  createSignal,
  getObserver,
  getOwner,
  isEqual,
  latest,
  onCleanup,
  resolve,
  runWithOwner,
  untrack,
  type Accessor,
  type MemoOptions,
  type Setter,
  type SignalOptions,
} from 'solid-js'
import { isPromiseLike } from './promise-like'
import type { Source } from './source'
import { createTodoStepsManager, type TodoStepsManager, type TodoStep } from './state-steps'
import { createAutoTrackRunner, collectStateDependency } from './auto-track-runner'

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

/** 实例的构造取值、读取来源和完成通知。 */
type StateConstructorOptions = StateSolidjsOptions<any> & {
  /** 供读取时消费的值或函数。 */
  sideEffect: unknown

  /** 函数构造时执行一次；State 输入在每次读取工作中选定。 */
  compute?: Accessor<unknown> | StateCore | readonly StateCore[]

  /** 当内部已解析的持有值替换时调用。 */
  onValueChange?: (previous: any, current: any) => void
}

/**
 * 保存当前值与待办；变化只登记，读取推进同步值，切片等待完整工作。
 */
export class StateCore<T = any> implements PromiseLike<T> {
  /** 当前已经完成的值。 */
  #current: unknown = unsettled

  /** 本次读取接管的这一批待办的执行管理器。 */
  #todoStepsManager: TodoStepsManager | undefined

  /** 尚未被读取接管的 TodoStep 列表；公约见 {@link TodoStep}。 */
  #todoSteps: TodoStep[] = []

  /** 步骤队列的原生通知读端，与 #todoSteps 共享数组。 */
  #getTodoSteps: Accessor<TodoStep[]>

  /** 步骤队列的原生写端，与 #todoSteps 共享数组。 */
  #setTodoSteps: Setter<TodoStep[]>

  /** compute 与 sideEffect 的执行及依赖追踪器。 */
  #autoTrackRunner: ReturnType<typeof createAutoTrackRunner> | undefined

  /** 相等判断、写入作用域与完成通知。 */
  #stateSolidjsOptions: StateSolidjsOptions<any> & Pick<StateConstructorOptions, 'onValueChange'>

  /** 创建时的 Solid 作用域。 */
  #owner = getOwner()

  /**
   * 函数 compute 构造时只计算一次；State 输入与 sideEffect 等实际读取。
   */
  constructor(options: StateConstructorOptions) {
    this.#stateSolidjsOptions = options
    /** 首次读取的待办，与原生通知端共享列表。 */
    const initialTodoSteps = this.#todoSteps
    ;[this.#getTodoSteps, this.#setTodoSteps] = createSignal(initialTodoSteps, {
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
    if (isFunction(options.compute)) {
      /** 一次构造结果，可能尚在等待。 */
      const computed = this.#autoTrackRunner!.computeResult
      if (isPromiseLike(computed)) {
        /** 只等待构造结果的选定工作。 */
        const initializationManager = this.#createTodoStepsManager([{ run: () => computed }])
        this.#todoStepsManager = initializationManager
        computed.then(
          value => {
            if (this.#current !== unsettled) return
            if (this.#todoStepsManager === initializationManager) this.#todoStepsManager = undefined
            this.#storeCompletedResult(value)
            this.#notifyReactiveConsumers()
          },
          () => {
            if (this.#current === unsettled) this.#notifyReactiveConsumers()
          },
        )
      } else this.#current = computed
    }
    if (needsSideEffectExecution)
      initialTodoSteps.push(this.#autoTrackRunner!.createSideEffectTodoStep())
    else if (isPromiseLike(options.sideEffect))
      this.#todoStepsManager = this.#createTodoStepsManager([{ run: () => options.sideEffect }])
    else {
      this.#current = options.sideEffect
      this.#todoStepsManager = undefined
    }
    if (this.#owner) onCleanup(() => this.#subscriber.removeAllListeners())
  }

  /**
   * 登记本地更新并同步通知依赖；绝对值覆盖旧工作，函数只入队。
   */
  set(dispatch: Source<T> | ((previous: T) => Source<T>)): this {
    if (isFunction(dispatch)) {
      this.#setTodoSteps(todoSteps => {
        todoSteps.push({ run: dispatch as TodoStep['run'] })
        return todoSteps
      })
    } else if (isState(dispatch)) {
      this.#setTodoSteps(todoSteps => {
        this.#autoTrackRunner ??= this.#createAutoTrackRunner(undefined)
        this.#todoStepsManager = this.#createTodoStepsManager([
          this.#autoTrackRunner.createReturnedStateTodoStep(dispatch),
        ])
        todoSteps.length = 0
        return todoSteps
      })
    } else if (isPromiseLike(dispatch)) {
      this.#setTodoSteps(todoSteps => {
        this.#todoStepsManager = this.#createTodoStepsManager([{ run: () => dispatch }])
        todoSteps.length = 0
        return todoSteps
      })
    } else {
      /** 未接管的步骤或尚未完成的当次工作。 */
      const hasPendingUpdates = this.#todoSteps.length > 0 || this.#todoStepsManager?.finished === false

      /** 当前完成值的相等规则。 */
      const equals = this.#stateSolidjsOptions.equals ?? isEqual

      if (!hasPendingUpdates && this.#current !== unsettled && equals && equals(this.#current, dispatch)) return this
      this.#setTodoSteps(todoSteps => {
        this.#todoStepsManager = undefined
        this.#storeCompletedResult(dispatch)
        todoSteps.length = 0
        return todoSteps
      })
    }
    this.#subscriber.emit('todoStepsChanged', [])
    this.#subscriber.emit('localDispatch', [this.accessor])
    return this
  }

  /**
   * 供 val 读取；业务观察者只依赖完成值，来源读取则接续本次完整输入。
   */
  _read = (): T => {
    this.#autoTrackRunner?.activate()
    if (collectStateDependency(this)) {
      this.#todoStepsManager = untrack(() => this.#createTodoStepsManager(this.#todoSteps, this.#todoStepsManager))

      /** 当前来源选定的上游工作。 */
      const manager = this.#todoStepsManager
      if (!manager) return this.#current as T
      untrack(() => manager.advanceUntilPending())
      return (manager.finished ? this.#current : manager.read()) as T
    }
    if (!getObserver()) return this.#readAvailableValue() as T
    this.#solidAccessor ??= runWithOwner(
      this.#owner,
      () =>
        createSignal(() => this.#readAvailableValue(), {
          name: this.#stateSolidjsOptions.name,
          equals: this.#stateSolidjsOptions.equals,
          lazy: true,
        })[0],
    )
    return latest(this.#solidAccessor) as T
  }

  /** 完成值的原生响应式读端。 */
  #solidAccessor: Accessor<unknown> | undefined

  /**
   * 消费本次同步前缀；尚无完成值时交付原生等待或错误。
   */
  #readAvailableValue(): unknown {
    this.#getTodoSteps()
    this.#todoStepsManager = untrack(() => this.#createTodoStepsManager(this.#todoSteps, this.#todoStepsManager))

    /** 本次选定的工作。 */
    const manager = this.#todoStepsManager
    manager?.advanceUntilPending()
    return this.#current !== unsettled ? this.#current : manager?.read()
  }

  /**
   * 返回本次读取选中的一批待办及其异步结果的固定读端，供下游切片与 compute 等待；未选中时返回 undefined。
   * 内部使用，取得读端不推进计算；一般业务通过 val／slice 读取。
   */
  _getCompletionReader() {
    collectStateDependency(this)
    this.#todoStepsManager = this.#createTodoStepsManager(this.#todoSteps, this.#todoStepsManager)
    return this.#todoStepsManager?.read
  }

  /**
   * 返回本次完整工作的 Promise，后续写入不改变这次选择。
   */
  _slice(): Promise<T> {
    this.#autoTrackRunner?.activate()
    /** 本次固定的完整读端。 */
    const read = runWithOwner(null, () => {
      this.#todoStepsManager = this.#createTodoStepsManager(this.#todoSteps, this.#todoStepsManager)
      return this.#todoStepsManager?.read ?? (() => this.#current as T)
    })
    return runWithOwner(null, () => resolve(read as Accessor<T>))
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
    return this.#subscriber.on('localDispatch', callback)
  }

  /**
   * State 的同步通知器，两个事件独立于 Solid 原生通知。
   * 本地 set：Solid 写端 → todoStepsChanged → localDispatch。
   * 来源登记：Solid 写端 → todoStepsChanged。
   * 异步恢复：#notifyReactiveConsumers；读取消费不发布同步事件。
   */
  #subscriber = new EventEmitter<{
    /** 成立的本地 set 及其惰性读端，不仅限于完成值变化。 */
    localDispatch: [read: Accessor<T>]

    /** 本地写入或来源登记，通知内部依赖登记下一步；读取消费不触发。 */
    todoStepsChanged: []
  }>();

  /**
   * 供内部依赖同步监听本地写入或来源登记，返回可取消的订阅。
   * 一般业务通过 subscribe 监听本地写入。
   */
  _onTodoStepsChanged(callback: () => void) {
    return this.#subscriber.on('todoStepsChanged', callback)
  }

  /**
   * 创建 compute 与 sideEffect 的执行及依赖追踪器，接入队列和完成通知。
   */
  #createAutoTrackRunner(sideEffect: unknown, compute?: StateConstructorOptions['compute']) {
    return createAutoTrackRunner({
      sideEffect,
      compute,
      owner: this.#owner,
      getQueuedTodoSteps: () => this.#todoSteps,
      observeTodoSteps: this.#getTodoSteps,
      registerTodoStep: todoStep => this.#replaceQueuedTodoSteps([todoStep]),
      notify: () => this.#notifyReactiveConsumers(),
    })
  }

  /**
   * 登记来源待办；这里只替换列表，不执行业务。
   */
  #replaceQueuedTodoSteps(todoSteps: TodoStep[]) {
    this.#todoSteps.splice(0, Infinity, ...todoSteps)
    this.#notifyReactiveConsumers()
    this.#subscriber.emit('todoStepsChanged', [])
  }

  /**
   * 让 Solid 消费者重新读取本 State，待办登记或异步恢复均可通知，不发布同步事件。
   */
  #notifyReactiveConsumers() {
    runWithOwner(null, () => this.#setTodoSteps(todoSteps => todoSteps))
  }

  /**
   * 将当前值与完成通知交给 TodoStepsManager，返回接管后的执行管理器，由调用处保存。
   */
  #createTodoStepsManager(queuedTodoSteps: TodoStep[], previousManager?: TodoStepsManager) {
    return createTodoStepsManager(queuedTodoSteps, this.#current === unsettled ? undefined : this.#current, {
      owner: this.#owner,
      previousManager,
      progress: (manager, value) => {
        if (this.#todoStepsManager === manager) this.#storeCompletedResult(value)
      },
    })
  }

  /**
   * 保存变化后的完成值，交付此前值与新值。
   */
  #storeCompletedResult(value: unknown) {
    /** 完成值的相等规则。 */
    const equals = this.#stateSolidjsOptions.equals ?? isEqual
    if (this.#current !== unsettled && equals && equals(this.#current, value)) return
    /** 本次替换前的完成值。 */
    const previous = this.#current
    this.#current = value
    if (previous !== unsettled) this.#stateSolidjsOptions.onValueChange?.(previous, value)
  }
}

/**
 * State 实例的值与待办管理器。
 *
 * 保存接受值，协调写入、同步读取和完整切片。
 *
 * 让同步读取与异步切片共用同一份状态，后续写入不改动已有切片。
 */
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
import { createTodoStepsManager, type TodoStepsManager, type TodoStep, type StateProduct, type CompletedResult } from './state-steps'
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

/** 实例的构造取值、读取来源和完成通知。 */
type StateConstructorOptions = StateSolidjsOptions<any> & {
  /** 普通值直接持有；函数与 State 输入等待读取。 */
  sideEffect: unknown

  /** 函数构造时执行一次；State 输入在每次读取工作中选定。 */
  compute?: Accessor<unknown> | StateCore | readonly StateCore[]

  /** 当内部已解析的持有值替换时调用。 */
  onValueChange?: (previous: any, current: any) => void
}

/**
 * 持有接受值与待办，函数更新按需执行，切片续接已选工作。
 */
export class StateCore<T = any> implements PromiseLike<T> {
  /** Solid 原生调试、相等判断与写入作用域配置。 */
  #stateSolidjsOptions: StateSolidjsOptions<any>

  /** 创建时的 Solid 作用域。 */
  #owner = getOwner()

  /** 当前持有的成功步骤产物，完成的 undefined 也保存在 value 中。 */
  #current: CompletedResult | typeof unsettled = unsettled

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

  /**
   * 函数 compute 构造时执行一次；普通 sideEffect 值直接覆盖，函数与 State 等待读取。
   */
  constructor(options: StateConstructorOptions) {
    this.#stateSolidjsOptions = { name: options.name, equals: options.equals, ownedWrite: options.ownedWrite }
    this.#onValueChange = options.onValueChange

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
            this.#acceptCompletedResult({ value })
            this.#notifyReactiveConsumers()
          },
          () => {
            if (this.#current === unsettled) this.#notifyReactiveConsumers()
          },
        )
      } else this.#current = { value: computed }
    }
    if (needsSideEffectExecution)
      initialTodoSteps.push(this.#autoTrackRunner!.createSideEffectTodoStep())
    else if (isPromiseLike(options.sideEffect))
      this.#todoStepsManager = this.#createTodoStepsManager([{ run: () => options.sideEffect }])
    else {
      this.#current = { value: options.sideEffect }
      this.#todoStepsManager = undefined
    }
    if (this.#owner) onCleanup(() => this.#subscriber?.removeAllListeners())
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

      if (!hasPendingUpdates && this.#current !== unsettled && equals && equals(this.#current.value, dispatch)) return this
      this.#setTodoSteps(todoSteps => {
        this.#todoStepsManager = undefined
        this.#acceptCompletedResult({ value: dispatch })
        todoSteps.length = 0
        return todoSteps
      })
    }
    this.#subscriber?.emit('todoStepsChanged', [])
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
    if (this.#todoSteps.length)
      this.#todoStepsManager = untrack(() => this.#createTodoStepsManager(this.#todoSteps, this.#todoStepsManager))

    /** 本次选定的工作。 */
    const manager = this.#todoStepsManager
    if (manager) runWithOwner(null, () => untrack(() => manager.advanceUntilPending()))
    return this.#current !== unsettled ? this.#current.value : manager?.read().value
  }

  /**
   * 接管当前待办并取得同步与完整读端，不执行业务计算。
   */
  _getReadProduct(): StateProduct {
    this.#todoStepsManager = this.#createTodoStepsManager(this.#todoSteps, this.#todoStepsManager)
    if (this.#todoStepsManager) return this.#todoStepsManager

    /** 已无待办时的当前完成值。 */
    const result = this.#current as CompletedResult
    return { readCurrent: () => result, read: () => result, finished: true }
  }

  /**
   * 取得本次完整产物的值读端，供构造计算等待；只选引用，不求值。
   */
  _getCompletionReader() {
    collectStateDependency(this)
    this.#todoStepsManager = this.#createTodoStepsManager(this.#todoSteps, this.#todoStepsManager)

    /** 本次已选中的同一份产物。 */
    const product = this.#todoStepsManager
    return product ? () => product.read().value : undefined
  }

  /**
   * 返回本次完整工作的 Promise，后续写入不改变这次选择。
   */
  _slice(): Promise<T> {
    /** 已选定的完整产物，后续写入不改选。 */
    const product = runWithOwner(null, () => this._getReadProduct())
    return runWithOwner(null, () => resolve(() => product.read().value as T))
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
    return this.#subscriber ??= new EventEmitter()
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
  #createTodoStepsManager(queuedTodoSteps: TodoStep[], previousManager?: TodoStepsManager) {
    return createTodoStepsManager(queuedTodoSteps, this.#current === unsettled ? undefined : this.#current, {
      owner: this.#owner,
      previousManager,
      completed: manager => {
        if (this.#todoStepsManager === manager) {
          this.#todoStepsManager = undefined
          this.#notifyReactiveConsumers()
        }
      },
      acceptResult: (manager, result) => this.#todoStepsManager === manager ? this.#acceptCompletedResult(result) : result,
    })
  }

  /** 接受值变化时的通知，不属于 Solid 原生配置。 */
  #onValueChange: StateConstructorOptions['onValueChange']

  /**
   * 按相等规则接受完成值，返回本 State 接受的产物。
   */
  #acceptCompletedResult(result: CompletedResult): CompletedResult {
    if (this.#current === result) return result

    /** 完成值的相等规则，不改变本次步骤的新归属。 */
    const equals = this.#stateSolidjsOptions.equals ?? isEqual

    /** 替换前已经接受的成功产物。 */
    const previous = this.#current
    if (previous !== unsettled && equals && equals(previous.value, result.value)) {
      this.#current = { value: previous.value }
      return this.#current
    }
    this.#current = result
    if (previous !== unsettled) this.#onValueChange?.(previous.value, result.value)
    return result
  }
}

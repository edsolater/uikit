/** 管理 State 的完成值、惰性更新和切片等待；待办公约见 {@link TodoDispatchStep}。 */
import { EventEmitter, isFunction, type Subscription } from '@edsolater/fnkit'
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
import { bindThis } from '../bind-this'
import { isPromiseLike } from './promise-like'
import type { val } from './read'
import type { Source } from './source'
import {
  createStateSteps,
  collectState,
  collectDependencies,
  createTrackedStepFactory,
  type StateSteps,
  type TodoDispatchStep,
} from './state-steps'
import { getCompletionReader, onInputInvalidated } from './state-source'

/**
 * 判断是否为 State。
 */
export function isState(value: unknown): value is State {
  return value instanceof State
}

/** set 提交的值或相对更新函数，作为 {@link TodoDispatchStep} 的输入。 */
type StateDispatch<T> = Source<T> | { dispatch(previous: T): Source<T> }['dispatch']

/** 配置调试名称、相等判断和写入作用域。 */
export type StateSolidjsOptions<T> = Pick<MemoOptions<T>, 'name' | 'equals'> & Pick<SignalOptions<T>, 'ownedWrite'>

/** 标记尚无完成值，区别于已完成的 undefined。 */
const unsettled = Symbol('state-unsettled')

/** 实例的构造取值、读取来源和完成通知。 */
type StateConstructorOptions = StateSolidjsOptions<any> & {
  /** 供读取时消费的值或函数。 */
  sideEffect: unknown
  /** 提供构造结果，构造时只调用一次。 */
  compute?: Accessor<unknown>
  /** 当内部已解析的持有值替换时。 */
  onValueChange?: (previous: any, current: any) => void
}

/**
 * 提供可写状态，按需计算；切片等待调用时选定的工作。
 */
export class State<T = any> implements PromiseLike<T> {
  /** 相等判断、写入作用域和完成通知配置。 */
  #stateSolidjsOptions: StateSolidjsOptions<any> & Pick<StateConstructorOptions, 'onValueChange'>

  /** 创建时的 Solid 作用域。 */
  #owner = getOwner()

  /**
   * 取得一次构造结果；普通值立即写入，函数等到读取才执行。
   */
  constructor(options: StateConstructorOptions) {
    this.#stateSolidjsOptions = options

    /** 首次读取的 {@link TodoDispatchStep} 列表，与响应式队列保持同一列表。 */
    const initialSteps: TodoDispatchStep[] = []
    ;[this.#steps, this.#setSteps] = createSignal<TodoDispatchStep[]>(initialSteps, {
      equals: false,
      ownedWrite: options.ownedWrite,
    })

    /** 是否需要依赖跟踪或 sideEffect 调度。 */
    const needTrack = isState(options.sideEffect) || isFunction(options.sideEffect) || options.compute

    /** sideEffect 的初始待办步骤。 */
    const sideEffectSteps = needTrack ? this.#createSideEffectSteps(options.sideEffect) : []

    /** 取得构造结果，管理固定依赖与完成值。 */
    if (options.compute) {
      /** 本次构造结果与固定依赖。 */
      const { value: computeResult, dependencies } = this.#initializeCompute(options.compute)
      this.#computeDependencies = dependencies
      this.#replaceDependencySubscriptions(this.#dependencies)

      /** 设定当前值或pending */
      if (isPromiseLike(computeResult)) {
        /** 仅包含等待 compute 结果这一步的 Steps。 */
        const initializationSteps = this.#createSteps([{ run: () => computeResult }])
        this.#pending = initializationSteps
        computeResult.then(
          result => {
            if (this.#current !== unsettled) return
            if (this.#pending === initializationSteps) this.#pending = undefined
            this.#storeCompletedResult(result)
            this.#notifyReactiveConsumers()
          },
          () => {
            if (this.#current !== unsettled) return
            this.#notifyReactiveConsumers()
          },
        )
      } else {
        this.#current = computeResult
      }
    }

    /** 登记初始 sideEffect，函数留待读取。 */
    if (isState(options.sideEffect) || isFunction(options.sideEffect)) initialSteps.push(...sideEffectSteps)
    else if (isPromiseLike(options.sideEffect)) {
      this.#pending = this.#createSteps([{ run: () => options.sideEffect }])
    } else {
      this.#current = options.sideEffect
      this.#pending = undefined
    }

    /** 随创建作用域释放订阅。 */
    if (this.#owner)
      onCleanup(() => {
        this.#subscriptions.forEach(subscription => subscription.unsubscribe())
        this.#subscriber.removeAllListeners()
      })
  }

  /**
   * 执行一次 compute，返回结果与依赖。
   */
  #initializeCompute(compute: Accessor<unknown>) {
    /** 本次执行读取的依赖。 */
    let dependencies: State[] = []

    /** 同步结果或已开始的 Promise。 */
    const value = untrack(() =>
      collectDependencies(compute, states => {
        dependencies = states
      }),
    )

    return { value, dependencies }
  }

  /** 当前完成值。 */
  #current: unknown = unsettled

  /** 当前 {@link StateSteps} 及执行进度。 */
  #pending: StateSteps | undefined

  /** 未读 Step 列表的响应式读端。 */
  #steps: Accessor<TodoDispatchStep[]>

  /** 写入待办并通知 Solid 消费者。 */
  #setSteps: Setter<TodoDispatchStep[]>

  /** 构造时收集的固定依赖。 */
  #computeDependencies: State[] = []

  /** 依赖变化时登记下一次 sideEffect，不立即执行。 */
  #scheduleSideEffect: (() => void) | undefined

  /**
   * 登记更新并返回自身。函数读取时执行，直接值覆盖旧工作；成立的写入通知订阅者。
   */
  @bindThis
  set(dispatch: StateDispatch<T>): this {
    /** 判断直接写入是否改变当前值。 */
    const equals = this.#stateSolidjsOptions.equals ?? isEqual

    /** 是否可跳过没有待办的同值直接写入。 */
    const canSkipUnchangedDispatch =
      !isFunction(dispatch) &&
      !isState(dispatch) &&
      !isPromiseLike(dispatch) &&
      this.#current !== unsettled &&
      !untrack(this.#steps).length &&
      (!this.#pending || this.#pending.finished) &&
      equals &&
      equals(this.#current, dispatch)

    if (canSkipUnchangedDispatch) return this
    /** 写入作用域允许后才修改待办。 */
    this.#setSteps(queuedSteps => {
      if (isFunction(dispatch)) queuedSteps.push({ run: dispatch as TodoDispatchStep['run'] })
      else {
        /** 是否需在读取时解析 State 或 Promise。 */
        const needsResolution = isState(dispatch) || isPromiseLike(dispatch)

        this.#pending = needsResolution ? this.#createSteps([{ run: () => dispatch }]) : undefined
        if (isState(dispatch)) this.#followResultState(dispatch)
        if (!this.#pending) this.#storeCompletedResult(dispatch)
        queuedSteps.length = 0
      }
      return queuedSteps
    })
    this.#subscriber.emit('changed', [this.accessor])
    this.#subscriber.emit('invalidated', [])
    return this
  }

  /** 函数读取及返回值涉及的 State 依赖。 */
  #dependencies: State[] = []

  /** 当前依赖的订阅。 */
  #subscriptions: Subscription[] = []

  /** 需重跑 sideEffect 的依赖数量。 */
  #readDependencyCount = 0

  /**
   * 跟随返回的 State，保留原函数的成功结果和读取依赖。
   */
  #followResultState(value: unknown) {
    this.#replaceDependencySubscriptions(this.#dependencies.slice(0, this.#readDependencyCount), value)
  }

  /**
   * 订阅本次依赖并解除旧分支；读取依赖变化时登记 sideEffect，结果 State 变化时只重读结果。
   */
  #replaceDependencySubscriptions(states: State[], result?: unknown) {
    states = [...new Set([...this.#computeDependencies, ...states])]
    this.#readDependencyCount = states.length
    if (isState(result) && !states.includes(result)) states.push(result)
    this.#subscriptions.forEach(subscription => subscription.unsubscribe())
    this.#dependencies = states
    this.#subscriptions = states.map((state, index) =>
      state[onInputInvalidated](() => {
        if (index < this.#readDependencyCount) this.#scheduleSideEffect?.()
        else if (!untrack(this.#steps)[0]?.dependency)
          this.#replaceUnreadSteps([{ absolute: true, run: () => state }])
      }),
    )
  }

  /**
   * 创建 sideEffect 待办步骤；读取时执行，依赖变化后重新登记。
   */
  #createSideEffectSteps(input: unknown): TodoDispatchStep[] {
    /** 生成下次读取的来源步骤，不立即求值。 */
    const createNextStep = !isFunction(input)
      ? () => ({ absolute: true, run: () => input }) as TodoDispatchStep
      : createTrackedStepFactory(
          () => input(),
          this.#owner,
          () => this.#scheduleSideEffect?.(),
          () => this.#notifyReactiveConsumers(),
          () => this.#steps(),
          (states, result) => this.#replaceDependencySubscriptions(states, result),
        )
    /**
     * 生成下次读取来源的待办。
     */
    const createNextSteps = () => {
      /** 标明依赖触发的工作，供读取时取代旧结果。 */
      const first = createNextStep()
      first.dependency = true
      return [first]
    }
    this.#scheduleSideEffect = () => this.#replaceUnreadSteps(createNextSteps())
    if (isState(input)) this.#replaceDependencySubscriptions([input])
    return createNextSteps()
  }

  /**
   * 替换未读待办，通知消费者和依赖方。
   */
  #replaceUnreadSteps(steps: TodoDispatchStep[]) {
    untrack(this.#steps).splice(0, Infinity, ...steps)
    this.#notifyReactiveConsumers()
    this.#subscriber.emit('invalidated', [])
  }

  /**
   * 通知 Solid 消费者读取最新进展。
   */
  #notifyReactiveConsumers() {
    runWithOwner(null, () => this.#setSteps(queuedSteps => queuedSteps))
  }

  /**
   * 选定本次读取的 Steps，供同步读取和切片共用；旧切片保留原工作。
   */
  #prepareReadSteps(): StateSteps | undefined {
    /** 让当前读取跟随待办变化。 */
    const queuedSteps = this.#steps()
    if (queuedSteps.length) {
      /** 本次读取接管的待办。 */
      const steps = queuedSteps.splice(0)
      /** 是否替换原工作。 */
      const absolute = steps[0].absolute
      this.#pending = this.#createSteps(steps, absolute ? undefined : this.#pending)
    }
    return this.#pending
  }

  /**
   * 创建本次读取的 Steps，保存进度并支持异步等待；单步也适用。
   */
  #createSteps(dispatchSteps: TodoDispatchStep[], previous?: StateSteps) {
    return createStateSteps(dispatchSteps, this.#current === unsettled ? undefined : this.#current, {
      owner: this.#owner,
      previous,
      progress: (steps, value, result) => {
        if (this.#pending !== steps) return
        this.#storeCompletedResult(value)
        if (isState(result)) this.#followResultState(result)
      },
    })
  }

  /**
   * 让其他 State 接续本次工作；没有待办时返回 undefined。
   */
  [getCompletionReader]() {
    return this.#prepareReadSteps()?.read
  }

  /**
   * 供接收 accessor 的接口读取此 State；取得属性时不求值。
   */
  get accessor(): Accessor<T> {
    return this._read
  }

  /**
   * 内部读取入口。业务使用 {@link val}。
   * 供 val 同步取值并跟随更新；作为其他 State 的输入时等待本次工作，普通消费取得已完成值。
   * 已有完成值时不向原生 isPending 报告后续等待；首次无值仍交给 Loading。
   */
  _read = (): T => {
    if (collectState(this)) {
      /** 本次副作用等待的上游工作。 */
      const selected = runWithOwner(null, () => this.#prepareReadSteps())
      return (selected ? selected.read() : runWithOwner(null, () => this.#readAvailableValue())) as T
    }
    if (!getObserver()) return this.#readAvailableValue() as T
    this.#native ??= runWithOwner(
      this.#owner,
      () =>
        createSignal<unknown>(() => this.#readAvailableValue(), {
          name: this.#stateSolidjsOptions.name,
          equals: this.#stateSolidjsOptions.equals,
          lazy: true,
        })[0],
    )
    return latest(this.#native) as T
  }

  /**
   * 消费当前可完成的待办并返回完成值；首次无值时抛出原生 NotReady。
   */
  #readAvailableValue(): unknown {
    this.#steps()
    /** 本次读取的工作。 */
    const selected = untrack(() => this.#prepareReadSteps())
    selected?.advanceUntilPending()
    return this.#current !== unsettled ? this.#current : selected?.read()
  }

  /**
   * 保存变化后的完成值，并通知前值与新值。
   */
  #storeCompletedResult(value: unknown) {
    /** 判断完成值是否变化。 */
    const equals = this.#stateSolidjsOptions.equals ?? isEqual

    /** 是否与已有完成值相同。 */
    const isUnchangedCompletedValue = this.#current !== unsettled && equals && equals(this.#current, value)

    if (isUnchangedCompletedValue) return
    /** 完成通知的前值。 */
    const previous = this.#current
    this.#current = value
    if (previous !== unsettled) this.#stateSolidjsOptions.onValueChange?.(previous, value)
  }

  /** 完成值的原生响应式读端。 */
  #native: Accessor<unknown> | undefined

  /**
   * 供 await 和 Promise 等待此 State，向回调交付结果或原始错误。
   */
  then: Promise<T>['then'] = (onfulfilled, onrejected) => this._slice().then(onfulfilled, onrejected)

  /**
   * 返回本次完整结果的 Promise；等待已选定的后续计算，新写入不改选原切片。
   */
  _slice(): Promise<T> {
    /** 本次工作的读端，没有待办时读取完成值。 */
    const read = runWithOwner(null, () => this.#prepareReadSteps()?.read ?? (() => this.#current as T))
    return runWithOwner(null, () => resolve(read as Accessor<T>))
  }

  /** 本地写入和上游失效的通知器。 */
  #subscriber = new EventEmitter<{
    /** 供订阅者按需读取写入结果。 */
    changed: [read: Accessor<T>]

    /** 通知依赖方登记待办。 */
    invalidated: []
  }>()

  /**
   * 监听成立的本地写入，回调获得惰性读端；返回可取消的订阅。
   */
  subscribe(callback: (read: Accessor<T>) => void) {
    return this.#subscriber.on('changed', callback)
  }

  /**
   * 让其他 State 监听本地写入和上游失效，安排自己的待办；订阅可取消。
   */
  [onInputInvalidated](callback: () => void) {
    return this.#subscriber.on('invalidated', callback)
  }
}

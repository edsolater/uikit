/** State 实例持有当前值、待办和订阅；实际读取建立依赖，一次切片的执行进度归 Range。 */
import { EventEmitter, isFunction, type Subscription } from '@edsolater/fnkit'
import { bindThis } from '../bind-this'
import {
  createMemo,
  createReaction,
  createRoot,
  createSignal,
  getObserver,
  getOwner,
  isDisposed,
  isEqual,
  latest,
  NotReadyError,
  onCleanup,
  resolve,
  runWithOwner,
  untrack,
  type Accessor,
  type Setter,
  type MemoOptions,
  type SignalOptions,
} from 'solid-js'
import { isPromiseLike } from './promise-like'
import {
  createStateRange,
  type StateRange,
  type UpdateStep,
} from './state-range'
import { getCompletionReader, onInputInvalidated } from './state-source'
import type { Source } from './source'
import type { val } from './read'
import { installStatePlugins, type StatePlugin } from './plugins/state-plugin'

/**
 * 判断输入是否为 State 类的实例。识别时不读取实例的当前值。
 */

export function isState(value: unknown): value is State {
  return value instanceof State
}


/**
 * State.set 提交的直接输入，或按上一步完成值计算下一输入的更新函数。
 * 更新函数沿用方法参数的双变规则。扩宽读取值域后，写入仍须遵守原实例的值域。
 */
type StateUpdate<T> =
  | Source<T>
  | {
      /**
       * 根据上一步的完成值计算下一步输入。
       */
      update(previous: T): Source<T>
    }['update']

/** 构建 State 时使用的调试名称、相等规则和原生写入作用域配置。 */
export type StateOptions<T> = Pick<MemoOptions<T>, 'name' | 'equals'> &
  Pick<SignalOptions<T>, 'ownedWrite'>

/** 完成值使用同一个盒交给原生展示端，保留对象和函数本身的身份。 */
type BoxedValue = {
  /** 已完成的值，允许为 undefined。 */
  value: unknown
}

/** State 构造函数接收的配置，包含可选的上游值映射。 */
type StateConstructorOptions = StateOptions<any> & {
  /** 读取时消费的值、State、Promise 或函数。 */
  sideEffect: unknown

  /** 构造时只解析一次的初始值，可通过异步来源提供。 */
  compute?: unknown

  /**
   * 将上游 State 的完成值转换为新实例的输入。
   */
  map?: (value: any) => unknown

  /** 装到当前实例上的插件。 */
  plugin?: StatePlugin<any>[]
}

/** 读取阶段的工作。首次取用时替换旧范围，普通更新接在范围末尾。 */
type SideEffectStep = {
  /** 步骤是否只读取上一次返回的 State。真正的依赖失效优先于旧结果的更新。 */
  followed?: true

  /** 取得这次读取独占的执行范围。 */
  prepare(): StateRange
}

/** 队列中的绝对读取与相对更新。 */
type PendingStep = UpdateStep | SideEffectStep

/**
 * 执行一次 compute，并组织整个构造计算的结果。
 * 函数调用一次后，将返回值交给 readComputeInput；直接输入同样按单项处理。
 * 直接传入的 State 数组按原顺序读取：全部同步时返回值数组，
 * 有任一项需要等待时返回 Promise.all。单项的 State 读取与等待由
 * readComputeInput 负责，本函数负责 compute 的调用形式和数组结果的组合。
 * 当前函数返回的数组按普通值处理，只有直接传入的 State 数组会逐项读取。
 */
function resolveCompute(compute: unknown): unknown {
  /**
   * 取得一个构造输入的结果，供直接输入、函数返回值和 State 数组中的单项共用。
   * 普通值与 Promise 原样返回；State 已就绪时返回完成值，
   * 尚未就绪时返回等待本次选定结果的 Promise。业务错误原样抛出。
   * State 后续写入不会替换这里已经选定的执行范围。
   */
  function readComputeInput(input: unknown): unknown {
    if (!isState(input)) return input

    /**
     * 构造时选定的 State 读端。首次调用后保存本次范围的读端；
     * 没有待办范围时保存 accessor。异步恢复继续调用同一读端。
     */
    let read = () => {
      read = input[getCompletionReader]() ?? input.accessor

      return read()
    }
    try {
      return read()
    } catch (error) {
      if (!(error instanceof NotReadyError)) throw error
      /** 原生等待恢复后继续读取已选定的结果，交付标准 Promise。 */
      return resolve(() => read())
    }
  }

  if (isFunction(compute)) return readComputeInput(compute())
  if (
    !Array.isArray(compute) ||
    !compute.every(input => input instanceof State)
  )
    return readComputeInput(compute)

  /** 按输入顺序取得的完成值或异步切片。 */
  const values = compute.map(readComputeInput)

  return values.some(isPromiseLike) ? Promise.all(values) : values
}

/**
 * 建立 State 的按需更新关系。副作用读取其他 State 时，在这里登记依赖，
 * 供所属 State 订阅；以后上游变化只安排重新计算，实际计算留到下次读取。
 * 执行副作用前启用这份记录，执行结束后恢复外层记录。
 * 没有副作用正在执行时为 undefined，普通读取无需登记依赖。
 */
let currentSideEffectExecution:
  | {
      /** 判断一次读取是否应登记到当前副作用，排除 untrack 和其他计算作用域的读取。 */
      observer: ReturnType<typeof getObserver>

      /** 本次执行需要订阅的上游 State，用于在上游变化时安排下一次计算。 */
      dependencies: Set<State>
    }
  | undefined

/**
 * 一个可写的状态实例。同步读取消费当前可完成的待办，切片等待读取时已登记的全部工作。
 * 接受 Source 的入口可直接接收实例；接受读取函数的入口使用 accessor。
 */
export class State<T = any> implements PromiseLike<T> {
  /** 这个 State 的名称、值相等判定和写入作用域配置。 */
  #options: StateOptions<any>

  /** 创建这个 State 时所在的 Solid 作用域。 */
  #owner = getOwner()

  /**
   * 构造时执行一次 compute。sideEffect 按需交付，普通独立初值直接保存。
   */
  constructor(options: StateConstructorOptions) {
    /** 配置是否提供独立的构造计算。 */
    const hasCompute = 'compute' in options

    /** 构造计算、读取阶段输入、映射与插件各自消费，实例只保留原生状态配置。 */
    const { compute, sideEffect, map, plugin, ...signalOptions } = options

    this.#options = signalOptions

    this.#skipFirstSideEffect = hasCompute && isFunction(sideEffect)

    /** 首次读取负责选取的副作用待办。 */
    const first = this.#sideEffectStep(sideEffect, hasCompute, map)

    ;[this.#queue, this.#setQueue] = createSignal<PendingStep[]>(
      first ? [first] : [],
      {
        equals: false,
        ownedWrite: options.ownedWrite,
      },
    )

    if (first && sideEffect instanceof State)
      this.#dependOn([sideEffect], first)
    if (this.#owner)
      onCleanup(() => {
        this.#dependencySubscriptions.forEach(subscription =>
          subscription.unsubscribe(),
        )
        this.#followedSubscription?.unsubscribe()
        this.#disposeSideEffect?.()
        this.#subscriber.removeAllListeners()
      })

    if (hasCompute) this.#startCompute(compute)
    else if (isPromiseLike(sideEffect)) this.#pending = { input: sideEffect }
    else if (!(sideEffect instanceof State) && !isFunction(sideEffect))
      this.#current = { value: sideEffect }

    if (plugin?.length) {
      this.#publishPluginCommits = hasCompute
      installStatePlugins(
        this,
        plugin,
        hasCompute
          ? listener => {
              this.#subscriber.on('committed', listener)
            }
          : undefined,
      )
    }
  }

  /** 首次读取有 compute 的函数形式时，暂时只交付构造阶段的值。 */
  #skipFirstSideEffect = false

  /** 构造计算尚在等待的结果。读取后，记录同一份工作对应的范围。 */
  #pendingCompute:
    | {
        /** 构造计算原有的 Promise 引用。 */
        input: Promise<unknown>

        /** 通过读取接管同一份计算时选定的范围。 */
        range?: StateRange
      }
    | undefined

  /**
   * 开始构造计算。只有 State 仍持有这份 Promise 时，它完成的值才提交。
   */
  #startCompute(compute: unknown) {
    /** 构造阶段得到的同步值或已启动的 Promise。 */
    const value = untrack(() => resolveCompute(compute))

    if (!isPromiseLike(value)) {
      this.#current = { value }
      return
    }

    /** State 本次持有的构造 Promise。读取和切片共享同一份工作。 */
    const pending = { input: Promise.resolve(value) }

    this.#current = { value: undefined }
    this.#pendingCompute = pending
    this.#pending = pending
    pending.input.then(
      value => {
        if (this.#pendingCompute !== pending) return
        if (
          this.#pending === pending ||
          this.#pending === this.#pendingCompute.range
        )
          this.#pending = undefined
        this.#commit(value)
        this.#resume()
      },
      () => {
        // 读取端持有原 Promise 并交付拒绝，这里只观察成功结果。
      },
    )
  }

  /** 待办队列的响应式读端。队列里是已登记、尚未被一次读取接管的更新步骤。 */
  #queue: Accessor<PendingStep[]>

  /** 同一待办队列的响应式写端，也是异步工作恢复时的更新通知入口。 */
  #setQueue: Setter<PendingStep[]>

  /**
   * 向当前 State 提交一次更新。函数进入待办队列，直接传入的输入替换旧待办。
   * 接受更新后同步通知订阅者，回调收到当前值的读取函数。返回当前实例。
   * @param dispatch 替换当前状态的输入，或根据上一步完成值计算下一值的函数。
   */
  @bindThis
  set(dispatch: StateUpdate<T>): this {
    /** 本次写入是否需要发出通知。相同值的直接写入被跳过时为 false。 */
    let shouldNotifySubscribers = true

    /** updates 是本次写入前仍未被读取接管的待办步骤。 */
    this.#setQueue(updates => {
      if (isFunction(dispatch))
        updates.push({ run: dispatch as UpdateStep['run'] })
      else {
        /** 直接写入的值相等判定。配置为 false 时关闭判定。 */
        const compareValues = this.#options.equals ?? isEqual

        if (
          !(dispatch instanceof State) &&
          !isPromiseLike(dispatch) &&
          this.#current &&
          !this.#pendingCompute &&
          (!this.#pending || this.#currentRange()?.finished) &&
          !updates.length &&
          compareValues &&
          compareValues(this.#current.value, dispatch)
        ) {
          shouldNotifySubscribers = false
          return updates
        }

        if (dispatch instanceof State) this.#follow(dispatch)
        this.#pending =
          dispatch instanceof State || isPromiseLike(dispatch)
            ? { input: dispatch }
            : undefined
        if (!this.#pending) this.#commit(dispatch)
        updates.length = 0
      }
      return updates
    })

    if (shouldNotifySubscribers) {
      this.#subscriber.emit('changed', [this.accessor])
      this.#subscriber.emit('invalidated', [])
    }

    return this
  }

  /** 副作用实际读取的上游 State，或创建时直接指定的 State。 */
  #dependencies: State[] = []

  /** 与 #dependencies 对应的失效订阅。 */
  #dependencySubscriptions: Subscription[] = []

  /** 函数或更新明确返回的 State，继续读取它时复用已执行的函数结果。 */
  #followedState: State | undefined

  /** 明确返回的 State 对应的失效订阅。 */
  #followedSubscription: Subscription | undefined

  /** 当前副作用的 Solid 执行作用域清理函数。 */
  #disposeSideEffect: (() => void) | undefined

  /** 建立副作用实际读到的 State 与待办之间的订阅。 */
  #dependOn(states: State[], step: SideEffectStep) {
    this.#dependencySubscriptions.forEach(subscription =>
      subscription.unsubscribe(),
    )
    this.#dependencies = states
    this.#dependencySubscriptions = this.#dependencies.map(state =>
      state[onInputInvalidated](() => this.#schedule(step)),
    )
  }

  /** 函数交付 State 后，跟随这个结果的更新。 */
  #follow(result: unknown) {
    /** 本次实际交付的 State，已作为依赖订阅的实例沿用已有订阅。 */
    const state =
      result instanceof State && !this.#dependencies.includes(result)
        ? result
        : undefined

    if (this.#followedState === state) return
    this.#followedSubscription?.unsubscribe()
    this.#followedState = state
    this.#followedSubscription = state?.[onInputInvalidated](() =>
      this.#schedule({
        followed: true,
        prepare: () => this.#range([{ run: () => state }]),
      }),
    )
  }

  /** 创建由读取触发的副作用待办。 */
  #sideEffectStep(
    input: unknown,
    hasCompute: boolean,
    map: StateConstructorOptions['map'],
  ): SideEffectStep | undefined {
    if (input instanceof State)
      return {
        prepare: () =>
          map
            ? this.#mapState(input, map)
            : this.#range([{ run: () => input }]),
      }
    if (!isFunction(input))
      return hasCompute && input !== undefined
        ? { prepare: () => this.#range([{ run: () => input }]) }
        : undefined

    /** 当前副作用的结果读端。原生等待恢复前，换分支可更新本次读端。 */
    let readResult: Accessor<unknown>

    /** 当前副作用是否停在原生异步读取处。 */
    let waiting = false

    /** 读取时执行副作用；已发现的依赖失效时重新登记此项。 */
    const step: SideEffectStep = {
      prepare: () => {
        /** 先前停在原生等待中的读取需要从新的结果继续。 */
        const wasWaiting = waiting

        waiting = false
        this.#disposeSideEffect?.()
        readResult = runWithOwner(this.#owner, () =>
          createRoot(dispose => {
            this.#disposeSideEffect = dispose

            /** 本次副作用交付的值或原始错误。 */
            let result: { value: unknown } | { error: unknown }

            /** 原生异步恢复是否已在这次执行中交付结果。 */
            let resumed = false

            /** Solid 在执行时识别原生依赖，失效后只重新登记待办。 */
            const execute = createReaction({
              effect: () => {
                if (resumed) resumed = false
                else this.#schedule(step)
              },
              error: error => {
                result = { error }
                waiting = false
                this.#resume()
              },
            })
            execute(() => {
              if (result && !waiting) return

              /** 这次执行是否正在续接前一次原生异步读取。 */
              const retrying = waiting

              /** 这次副作用实际读取到的 State。 */
              const dependencies = new Set<State>()

              /** 嵌套执行完成后恢复的外层副作用。 */
              const parent = currentSideEffectExecution

              currentSideEffectExecution = { observer: getObserver(), dependencies }
              try {
                result = {
                  value: hasCompute ? input(this.#current?.value) : input(),
                }
                resumed = retrying
              } catch (error) {
                result = { error }
                if (error instanceof NotReadyError) {
                  waiting = true
                  throw error
                }
              } finally {
                currentSideEffectExecution = parent
                this.#dependOn([...dependencies], step)
              }
              waiting = false
              if (retrying) this.#resume()
            })
            return () => {
              if ('value' in result) return result.value
              if (waiting) this.#queue()
              throw result.error
            }
          }),
        )

        if (wasWaiting && !waiting) this.#resume()
        return this.#range([], undefined, () => {
          /** 本次副作用返回的值或仍需跟随的 State。 */
          const result = readResult()

          this.#follow(result)
          return result
        })
      },
    }

    return step
  }

  /** 以既有完成值展示映射，同时等待本次选定的上游范围。 */
  #mapState(input: State, map: (value: any) => unknown) {
    /** 读取时选中的上游结果。 */
    const readCompletion = input[getCompletionReader]()

    try {
      /** 本轮已完成的上游值，可直接进入映射。 */
      const value = readCompletion ? readCompletion() : input._read()

      return this.#range([{ run: () => map(value) }])
    } catch (error) {
      if (!(error instanceof NotReadyError)) throw error

      /** 本次范围先展示可用的完成值，再映射正在等待的更新。 */
      const updates: UpdateStep[] = []

      if (!this.#current)
        try {
          /** 上游仍在等待时，首次展示可直接采用的完成值。 */
          const value = input._read()

          updates.push({ run: () => map(value) })
        } catch (waiting) {
          if (!(waiting instanceof NotReadyError)) throw waiting
        }

      updates.push({ run: () => input, readCompletion }, { run: map })
      return this.#range(updates)
    }
  }

  /** 上游失效以读取待办取代旧队列，只广播输入变化。 */
  #schedule(step: SideEffectStep) {
    /** 队列中已有的依赖读取优先于旧返回 State 的通知。 */
    const first = untrack(this.#queue)[0]

    if (step.followed && first && 'prepare' in first && !first.followed) return
    runWithOwner(null, () =>
      this.#setQueue(updates => {
        updates.splice(0, updates.length, step)
        return updates
      }),
    )
    this.#subscriber.emit('invalidated', [])
  }

  /** 同一次范围的恢复唤醒当前实例。 */
  #resume() {
    runWithOwner(null, () => this.#setQueue(updates => updates))
  }

  /** State 当前持有的待办或执行范围：读取前可以是尚待处理的来源，读取后是已选定的执行范围。 */
  #pending:
    | StateRange
    | {
        /** 尚未归入执行范围的上游 State 或 Promise。 */
        input: unknown
      }
    | undefined

  /** 选取本次读取负责的待办，绝对读取先建立范围，相对更新随后接入。 */
  #getCurrentRange(): StateRange | undefined {
    /** 当前待办队列。读取本身也让原生消费者跟随下一次写入。 */
    const updates = this.#queue()

    /** 首项可能是取代旧范围的副作用。 */
    const first = updates[0]

    /** 首次读取构造值时，函数副作用仍留给下一次读取。 */
    const skipSideEffect =
      this.#skipFirstSideEffect && first && 'prepare' in first

    this.#skipFirstSideEffect = false
    if (!skipSideEffect && first && 'prepare' in first) {
      updates.shift()
      this.#pending = first.prepare()
    }
    if (this.#pending && !('read' in this.#pending)) {
      /** 尚未转为执行步骤的 Promise 或 State 输入。 */
      const input = this.#pending.input

      /** 构造计算的等待记录，供原 Promise 继续完成。 */
      const pendingCompute = this.#pendingCompute

      this.#pending = this.#range([{ run: () => input }])
      if (pendingCompute && pendingCompute.input === input)
        pendingCompute.range = this.#pending
    }

    /** 留给本次读取的相对更新，构造值首次读取得以保留首项副作用。 */
    const relative = updates.splice(skipSideEffect ? 1 : 0) as UpdateStep[]

    if (relative.length)
      this.#pending = this.#range(relative, this.#currentRange())
    return this.#currentRange()
  }

  /**
   * 将当前范围的进度写入 State；被覆盖的范围继续完成已交付的切片。
   */
  #range(
    updates: UpdateStep[],
    previous?: StateRange,
    readInitializerResult?: Accessor<unknown>,
  ): StateRange {
    this.#rangeDisplayed = false
    return createStateRange(updates, this.#current?.value, {
      owner: this.#owner,
      previous,
      readInitializerResult,

      /**
       * 将当前范围新完成的一步提交给实例。旧范围仍可完成自己的切片。
       */
      progress: (selected, value, stepResult) => {
        if (this.#pending !== selected) return
        this.#commit(value)
        if (stepResult instanceof State) this.#follow(stepResult)
      },
    })
  }

  /**
   * 取得已经接管的范围，尚未消费的绝对来源只保留其引用。
   */
  #currentRange(): StateRange | undefined {
    return this.#pending && 'read' in this.#pending ? this.#pending : undefined
  }

  /**
   * 为相邻 State 提供本次范围的结果读端。没有待办时返回 undefined。
   */
  [getCompletionReader]() {
    return this.#getCurrentRange()?.read
  }

  /**
   * 返回稳定的读取函数。调用该函数时才消费待办，并参与所在作用域的追踪。
   */
  get accessor(): Accessor<T> {
    return this._read
  }

  /** 多个响应式消费者共享的当前值 memo，首次在普通响应式计算中读取时建立。 */
  #delivery: Accessor<unknown> | undefined

  /**
   * @deprecated 内部读取入口。业务使用 {@link val} 读取。
   * 来源计算连接严格范围；普通消费者通过原生 memo 读取完成前缀。
   * 已知限制：异步完成值有时会向自动消费者交付两次，例如 2→4→4；
   * 历史插件也可能记录这次重复交付。范围内业务步骤仍共享同一次结果。
   */
  _read = (): T => {
    if (
      currentSideEffectExecution &&
      currentSideEffectExecution.observer === getObserver()
    ) {
      currentSideEffectExecution.dependencies.add(this)

      /** 供外部初始化计算读取的固定范围。 */
      const selected = runWithOwner(null, () => this.#getCurrentRange())

      return (
        selected
          ? selected.read()
          : runWithOwner(null, () => this.#readCurrent())
      ) as T
    }
    if (!getObserver()) return this.#readCurrent() as T
    this.#delivery ??= runWithOwner(this.#owner, () =>
      createMemo(() => this.#readCurrent(), { ...this.#options, lazy: true }),
    )
    return latest(this.#delivery) as T
  }

  /** 当前执行范围是否已经过首次同步展示读取。 */
  #rangeDisplayed = false

  /**
   * 无待办时直接交完成值；活跃范围只推进可完成前缀，并保留原生等待链。
   */
  #readCurrent(): unknown {
    /** 本地待办。读取它也让当前响应式计算跟踪新写入。 */
    const updates = this.#queue()

    if (
      this.#current &&
      !updates.length &&
      (!this.#pending || this.#currentRange()?.finished)
    )
      return this.#current.value

    /** 这次同步读取接管的执行范围。 */
    const selected = untrack(() => this.#getCurrentRange())

    /** 当前范围是否第一次进入同步展示路径。 */
    const firstDisplay = !this.#rangeDisplayed

    if (selected) {
      this.#rangeDisplayed = true
      selected.advanceUntilPending()
    }
    if (selected && !selected.finished && this.#current) {
      this.#attach()
      if (firstDisplay) this.#resume()
    }
    if (!this.#native)
      return this.#current ? this.#current.value : selected?.read()
    if (this.#currentRange() && !this.#currentRange()!.finished)
      latest(this.#native)
    else untrack(() => latest(this.#native!))
    this.#queue()
    return this.#current ? this.#current.value : latest(this.#native).value
  }

  /** 最近一次完成的值。空槽表示尚无结果，{ value: undefined } 表示结果已确定为 undefined。 */
  #current: BoxedValue | undefined

  /**
   * 当前范围每次完成一项就提交完成值；已接入的原生展示端同步收到同一个盒。
   */
  #commit(value: unknown) {
    this.#pendingCompute = undefined

    /** 决定完成值是否需要替换的相等规则。配置为 false 时每次提交新值。 */
    const equals = this.#options.equals ?? isEqual

    if (this.#current && equals && equals(this.#current.value, value)) return
    /** 写入之前已交付的值，供历史插件记录。 */
    const previous = this.#current

    this.#current = { value }
    this.#setNative?.(this.#current)
    if (previous && this.#publishPluginCommits)
      this.#subscriber.emit('committed', [previous.value as T, value as T])
  }

  /** 带构造计算的 State 按每次真实提交向插件交付值的变化。 */
  #publishPluginCommits = false

  /** 异步等待期间承载已有完成值的 Solid signal 读端。仅在已有值且还有工作等待时建立。 */
  #native: Accessor<BoxedValue> | undefined

  /** 与 #native 配对的 signal 写端，接收与 #current 相同的完成值盒。 */
  #setNative: ((value: BoxedValue) => unknown) | undefined

  /**
   * 只有真实等待才接入原生展示端；已完成前缀与固定范围的等待状态 同时可观察。
   */
  #attach() {
    if (this.#native) return

    /** 展示 signal 是否已用最近完成值初始化。 */
    let seeded = false

    ;[this.#native, this.#setNative] = runWithOwner(
      this.#owner && !isDisposed(this.#owner) ? this.#owner : null,
      () =>
        createSignal<BoxedValue>(
          () => {
            this.#queue()
            if (!seeded && this.#current) {
              seeded = true
              return this.#current
            }

            /** State 此刻持有的执行范围。 */
            const selected = this.#currentRange()

            if (selected && !selected.finished) selected.read()
            return this.#current!
          },
          { ...this.#options, ownedWrite: true, equals: false },
        ),
    )
  }

  /**
   * 等待本次切片，后续写入由新的切片接管。
   * onfulfilled 接收完成值，onrejected 接收原始错误。
   */
  then<Fulfilled = T, Rejected = never>(
    onfulfilled?: ((value: T) => Fulfilled | PromiseLike<Fulfilled>) | null,
    onrejected?: ((reason: any) => Rejected | PromiseLike<Rejected>) | null,
  ): Promise<Fulfilled | Rejected> {
    return this._slice().then(onfulfilled, onrejected)
  }

  /**
   * slice 只等待捕获的固定范围，不回等可被后续写入替换的展示端。
   */
  _slice(): Promise<T> {
    /** 本次切片选中的范围。后续写入由其他范围处理。 */
    let selected: StateRange | undefined

    /** 是否已固定本次范围。没有待办时，选中的范围也可能是 undefined。 */
    let rangeSelected = false

    return runWithOwner(null, () =>
      resolve(() => {
        if (!rangeSelected) {
          selected = this.#getCurrentRange()
          rangeSelected = true
        }
        return (selected ? selected.read() : this.#current?.value) as T
      }),
    )
  }

  /** 这个 State 的事件订阅器，包含公开的写入通知和内部的来源失效通知。 */
  #subscriber = new EventEmitter<{
    /** 本地写入已生效的通知。载荷是当前值的读取函数。 */
    changed: [read: Accessor<T>]

    /** 来源已失效的通知，来自本地写入或上游变化。 */
    invalidated: []

    /** 同一实例交付新完成值时，交给插件的前值和新值。 */
    committed: [previous: T, current: T]
  }>()

  /**
   * 显式监听只交 getter，注册、取消和批量清理由 FNKit 管理。
   */
  subscribe(callback: (read: Accessor<T>) => void) {
    return this.#subscriber.on('changed', callback)
  }

  /**
   * 相邻 State 监听新写入与来源失效，不经公开订阅重新执行业务函数。
   */
  [onInputInvalidated](callback: () => void) {
    return this.#subscriber.on('invalidated', callback)
  }
}

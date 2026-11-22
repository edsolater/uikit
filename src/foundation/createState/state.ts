/** State 实例持有当前值、待办和订阅；来源追踪与一次切片的执行进度分别归 输入追踪器 和 Range。 */
import { EventEmitter, hasProperty, isFunction } from '@edsolater/fnkit'
import { bindThis } from '../bind-this'
import {
  createMemo,
  createSignal,
  getObserver,
  getOwner,
  isDisposed,
  isEqual,
  latest,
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
  collectState,
  createStateInputTracker,
  type InputUpdate,
} from './state-input-tracker'
import {
  createStateRange,
  type StateRange,
  type UpdateStep,
} from './state-range'
import {
  readDirectDeclarationKey,
  getCompletionReader,
  onInputInvalidated,
} from './state-source'
import type { Source } from './source'
import type { val, Val } from './read'
import {
  installStatePlugins,
  type InstalledPluginMembers,
  type StatePlugin,
} from './plugins/state-plugin'

export {
  defineStatePlugin,
  type StatePlugin,
  type StatePluginContext,
  type StatePluginMemberTypes,
  type StatePluginWithMemberTypes,
} from './plugins/state-plugin'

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
  /**
   * 将上游 State 的完成值转换为新实例的输入。
   */
  map?: (value: any) => unknown
}

/**
 * 一个可写的状态实例。同步读取消费当前可完成的待办，切片等待读取时已登记的全部工作。
 * 接受 Source 的入口可直接接收实例；接受读取函数的入口使用 accessor。
 */
export class State<T = any> implements PromiseLike<T> {
  /** 这个 State 的名称、值相等判定和写入作用域配置。 */
  #options: StateOptions<any>

  /** 创建这个 State 时所在的 Solid 作用域。 */
  #owner = getOwner()

  /** 本实例的输入追踪器，记录初始化函数依赖的 State，并订阅当前作为来源的 State。 */
  #inputTracker: ReturnType<typeof createStateInputTracker>

  /**
   * 从初始输入和配置建立实例。options.map 将已有 State 的完成值转换为本实例的输入。
   */
  constructor(initial: unknown, options: StateConstructorOptions) {
    this.#options = options
    this.#lastKnownDeclaration = initial
    if (isPromiseLike(initial)) this.#pending = { input: initial }
    else if (!isState(initial) && !isFunction(initial))
      this.#current = { value: initial }
    ;[this.#queue, this.#setQueue] = createSignal<UpdateStep[]>([], {
      equals: false,
      ownedWrite: options.ownedWrite,
    })
    this.#inputTracker = createStateInputTracker(initial, options.map, {
      owner: this.#owner,
      invalidation: this.#queue,
      invalidate: () => this.#invalidate(),
      resume: () => this.#resume(),
    })
    if (this.#owner) onCleanup(() => this.#subscriber.removeAllListeners())
  }

  /** 待办队列的响应式读端。队列里是已登记、尚未被一次读取接管的更新步骤。 */
  #queue: Accessor<UpdateStep[]>

  /** 同一待办队列的响应式写端，也是异步工作恢复时的更新通知入口。 */
  #setQueue: Setter<UpdateStep[]>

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
          !isState(dispatch) &&
          !isPromiseLike(dispatch) &&
          this.#current &&
          (!this.#pending || this.#currentRange()?.finished) &&
          !updates.length &&
          compareValues &&
          compareValues(this.#current.value, dispatch)
        ) {
          shouldNotifySubscribers = false
          return updates
        }

        this.#inputTracker.override(dispatch)
        this.#consumedInputUpdate = undefined
        this.#lastKnownDeclaration = dispatch
        this.#pending =
          isState(dispatch) || isPromiseLike(dispatch)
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

  /**
   * 来源变化只登记失效，直到下次读取才建立和消费新范围。
   */
  #invalidate() {
    runWithOwner(null, () =>
      this.#setQueue(updates => {
        updates.length = 0
        return updates
      }),
    )
    this.#subscriber.emit('invalidated', [])
  }

  /**
   * 同一次范围的恢复只唤醒本节点，不把完成进度广播成新的来源输入。
   */
  #resume() {
    runWithOwner(null, () => this.#setQueue(updates => updates))
  }

  /** 最近已被读取范围接管的那次输入更新，以对象身份区分不同更新。 */
  #consumedInputUpdate: InputUpdate | undefined

  /** 当前有权提交完成值的工作：读取前可以是尚待处理的来源，读取后是已选定的执行范围。 */
  #pending:
    | StateRange
    | {
        /** 尚未归入执行范围的上游 State 或 Promise。 */
        input: unknown
      }
    | undefined

  /**
   * 切下此刻已登记的来源与更新，不推进 updater；初始来源在读取时按需计算。
   * 通过来源更新的身份识别已接管的工作，不比较业务结果。
   */
  #getCurrentRange(): StateRange | undefined {
    this.#queue()

    /** 输入追踪器为本次读取准备的更新步骤。已有步骤按对象身份复用。 */
    const update = this.#inputTracker.prepareInputUpdate(Boolean(this.#current))

    if (update && update !== this.#consumedInputUpdate) {
      this.#consumedInputUpdate = update
      this.#pending = this.#range(
        update.updates,
        undefined,
        update.readInitializerResult,
      )
    }
    if (this.#pending && !('read' in this.#pending)) {
      /** 尚未转为执行步骤的 Promise 或 State 输入。 */
      const input = this.#pending.input

      this.#pending = this.#range([{ run: () => input }])
    }

    /** 尚未归入执行范围的本地待办。下面将它们接在当前范围后面。 */
    const updates = untrack(this.#queue)

    if (updates.length)
      this.#pending = this.#range(updates.splice(0), this.#currentRange())
    return this.#currentRange()
  }

  /**
   * 将固定范围的进度接回宿主；旧范围没有改写当前值或来源的资格。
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
        this.#lastKnownDeclaration = stepResult
        this.#commit(value)
        if (isState(stepResult)) this.#inputTracker.follow(stepResult)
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
    if (collectState(this)) {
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
      !this.#inputTracker.hasUnconsumedUpdate(this.#consumedInputUpdate) &&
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
    /** 决定完成值是否需要替换的相等规则。配置为 false 时每次提交新值。 */
    const equals = this.#options.equals ?? isEqual

    if (this.#current && equals && equals(this.#current.value, value)) return
    this.#current = { value }
    this.#setNative?.(this.#current)
  }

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

            /** 此刻仍有资格提交完成值的执行范围。 */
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

  /** 当前已知的直接声明，保留初始输入、绝对写入或最近完成步骤解包前的来源。 */
  #lastKnownDeclaration: unknown;

  /**
   * Props 合并要区分显式写入的 undefined 和当前值为 undefined 的上游 State。
   * 返回字段的来源本身；查询和普通读取共用待办已执行的结果。
   */
  [readDirectDeclarationKey](): unknown {
    /** 是否已把本实例登记为外层初始化函数的依赖。登记后在外层追踪域之外查询声明。 */
    const trackedByInitializer = collectState(this)

    return trackedByInitializer
      ? runWithOwner(null, () => this.#readLatestDeclaration())
      : this.#readLatestDeclaration()
  }

  /**
   * 读取队列以跟踪后续写入。直接写入的来源已知；若由初始化函数或待办决定，
   * 则推进到末项产生来源为止，把末项返回的 State 或 Promise 原样交给调用方。
   */
  #readLatestDeclaration(): unknown {
    /** 可能生成新声明的本地待办。 */
    const updates = this.#queue()

    if (!updates.length && !this.#inputTracker.usesInitializer())
      return this.#lastKnownDeclaration

    /** 可能产生最新声明的执行范围。 */
    const selected = this.#getCurrentRange()

    return selected ? selected.readLastStepResult() : this.#lastKnownDeclaration
  }

  /** 这个 State 的事件订阅器，包含公开的写入通知和内部的来源失效通知。 */
  #subscriber = new EventEmitter<{
    /** 本地写入已生效的通知。载荷是当前值的读取函数。 */
    changed: [read: Accessor<T>]

    /** 来源已失效的通知，来自本地写入或上游变化。 */
    invalidated: []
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

/**
 * 通过内部声明读取方法识别 State。检查过程不读取值或登记依赖。
 */
export function isState(value: unknown): value is State {
  return untrack(() => hasProperty(value, readDirectDeclarationKey, isFunction))
}

/** {@link createState} 的首个参数 initialValue：可直接传入来源，也可传入按需返回来源的初始化函数。 */
type StateInput<T> = Source<T> | (() => Source<T>)

/**
 * 从完整来源创建可写值状态，直接接收普通值、PromiseLike、State 及计算来源。
 * State 来源参与持续派生，Promise 沿原生机制交付完成值；调用方不必先用 val 解包。
 * 写入只改变当前状态，不回写上游；后续上游变化继续驱动计算来源。
 * 每次写入先登记，实际读取时按顺序计算仍有效的待办。
 * 完成值独立保存；新来源等待时继续交付已有完成值，来源完成后才替换它。
 * 成功步骤退出待办，重复读取不会重新执行已经完成的计算。
 * 传入 plugin 时，把各插件提供的属性和方法安装到返回的同一个 State。
 * @example
 * function Component() {
 *   const count = createState(0) // count 是一个 State<number>
 *   return <div>{val(count)}</div>
 * }
 * @example
 * const outside = createState(false)
 * const inside = createState(outside) // State<boolean>，不需要 () => val(outside)
 * inside.set(true) // 不回写 outside
 * @example
 * const count = createState(2, { plugin: [stateHistoryStack] })
 * count.set(5)
 * flush()
 * count.prev // 2
 *
 * @see [State 插件目录](./plugins/README.md)
 */
export function createState<T = unknown>(): State<Val<T> | undefined>

/**
 * 从已有 State 创建映射节点。map 在 untrack 中执行，返回来源仍持续跟随更新。
 */
export function createState<T, U>(
  initialValue: State<T>,
  options: StateOptions<Val<U>> & {
    /**
     * 将上游 State 的完成值转换为新实例的输入。
     */
    map: (value: T) => U

    /** 此重载仅创建映射节点，插件安装由插件重载处理。 */
    plugin?: never
  },
): State<Val<U>>

/**
 * 创建 State 并安装插件，返回包含各插件成员的同一实例。
 */
export function createState<
  T,
  const Plugins extends StatePlugin<NoInfer<Val<T>>>[],
>(
  initialValue: StateInput<T>,
  options: StateOptions<Val<T>> & {
    /** 安装到新实例上的插件，返回类型保留这些插件提供的成员。 */
    plugin: Plugins
  },
): State<Val<T>> & InstalledPluginMembers<Val<T>, Plugins>

/**
 * 从初始输入及可选配置创建可写 State。
 */
export function createState<T>(
  initialValue: StateInput<T>,
  options?: StateOptions<Val<T>> & {
    /** 此重载返回基础 State。安装插件时使用插件重载。 */
    plugin?: never
  },
): State<Val<T>>

/**
 * 根据初始输入构建实例，并在返回前安装选定的插件。
 */
export function createState(
  initialValue?: any,
  options: StateConstructorOptions & {
    /** 创建后安装到新实例上的插件。 */
    plugin?: StatePlugin<any>[]
  } = {},
): State<any> {
  /** 本次创建的实例，也是插件成员的安装目标。 */
  const instance = new State(initialValue, options)

  if (options.plugin?.length) installStatePlugins(instance, options.plugin)
  return instance
}

/**
 * State 的核心算法实现。
 *
 * 组织队列发布、实际读取与来源观察，为 State 和派生视图交付一致的读写行为。
 *
 * 核心集中维护提交与消费的时序，业务入口通过 read、write、source 和 queue 使用对应能力。
 * 队列的执行与原地坍缩由 state-queue.ts 负责，完整运行链见领域设计文档。
 *
 * @see ../doc/State默认惰性设计.md
 */
import { isFunction } from '@edsolater/fnkit'
import { createEffect, createMemo, createRoot, createSignal, getObserver, getOwner, isEqual, onCleanup, runWithOwner, untrack, type Accessor, type MemoOptions, type SignalOptions } from 'solid-js'
import { val } from './read'
import { isStateViewable } from './source'
import { isStateView, type StateView } from './state-view'
import { collapse, type Queue } from './state-queue'

/** State 与派生视图持有的内部队列入口，供显式上游交接同一份待办。 */
export const stateQueue = Symbol('StateQueue')
/** 取得依赖链当前可见的队列。附带首读和真实消费的交接入口。 */
type QueueReader = Accessor<Queue> & {
  /** 首读可选取已登记但尚未提交的写入。 */
  first?: Accessor<Queue>
  /** 把实际消费者接入上游的 unobserved 生命周期。 */
  observe?: () => void
}
/**
 * State 核心的四个内部入口。
 * 队列交接、完成值读取、原始来源查询和本地写入分别遵循各自的协议。
 */
type StateCore = {
  /** 消费待办并展开为完成值，参与原生响应式交付与消费生命周期。 */
  read: Accessor<unknown>
  /** 接受新来源或相对更新，只登记队列并发布变化。 */
  write: (source: unknown) => void
  /** 消费当前来源的待办，保留 StateView、PromiseLike 和函数数据等来源实体。 */
  source: Accessor<unknown>
  /** 观察当前队列及其提交时机，取得队列时保留待办。 */
  queue: QueueReader
}

/** 沿用 Solid 的交付与生命周期选项，同时约束 State 的等值写入和所属作用域内写入。 */
type Options = Pick<MemoOptions<unknown>, 'name' | 'equals' | 'loadingValue' | 'unobserved'> &
  Pick<SignalOptions<unknown>, 'ownedWrite'>
/** 为实际读过的来源安装原生观察。consumed 标识这次已经消费的队列。 */
type Watch = (get: QueueReader, consumed: Queue) => void
// 仅在计算步骤执行期间有效。以 observer 区分本轮读取和嵌套计算、untrack 中的读取。
let reading: { observer: ReturnType<typeof getObserver>; watch: Watch } | undefined

/**
 * 取得已有 State 或派生视图的队列，使后继来源可以共享同一前缀。
 * 外部 StateView 没有这个入口，按其公开读取协议消费。
 */
function queueOf(view: StateView) {
  return (view as StateView & { [stateQueue]?: QueueReader })[stateQueue]
}

/**
 * 选择本次要消费的队列，并在当前计算的读取范围内安装来源观察。
 * 非本轮 observer 的读取沿用 Solid 自身的追踪范围，保留 untrack 的含义。
 */
function consume(queue: QueueReader, select = queue) {
  if (!reading || reading.observer !== getObserver()) return select()
  const node = untrack(select)
  reading.watch(queue, node)
  return node
}

/**
 * 为普通来源、函数来源或映射来源建立 State 内部的读写入口。
 * read 交付完成值，write 登记本地更新，source 交付原始来源，queue 供后继来源观察。
 *
 * 传入 map 时，映射接收来源的完成值。函数来源和映射等到实际消费才执行。
 * 等值选项影响直接写入与结果交付，loadingValue 交由 Solid 处理等待展示。
 * 原 owner 释放时，已安装的来源观察随之退出。
 */
export function createStateCore(initial: unknown, options: Options = {}, map?: (value: any) => unknown): StateCore {
  // 来源入口延迟安装，仍须归 State 的创建作用域，不能归首次读取它的短期消费者。
  const owner = getOwner()
  const input = untrack(() => isStateView(initial)) ? initial as StateView : undefined
  // UIKit 视图直接交接原队列，外部视图通过公开读取协议发布完成值。
  const internal = input && queueOf(input)
  const upstream: QueueReader | undefined = internal ?? (map ? createMemo<Queue>(() => [val(initial)]) : undefined)
  let compute: (() => unknown) | undefined
  if (!upstream) {
    if (untrack(() => isFunction(initial))) compute = initial as () => unknown
    else if (input) compute = () => input._read()
  }
  // 同一槽位持有当前来源观察：函数来源的 Effect，或 mapper 交回的动态结果。
  let stopReading: (() => void) | undefined
  if (owner) onCleanup(() => stopReading?.())
  /** 最近采用或首读选中的上游队列。 */
  let inherited: Queue | undefined
  /** 显式上游提交时，为它交付的本地队列或映射待办。 */
  let inheritedResult: Queue
  /** 最近一次已接受、尚可供首读选用的本地写入。 */
  let pending: Queue | undefined
  /** 区分本地写入节点与继承节点，首读时维持覆盖顺序。 */
  let lastWrite: Queue | undefined

  const initialNode: Queue = compute ? defer() : [initial]
  const [signal, set] = upstream
    ? createSignal(() => {
        pending = undefined
        const next = upstream()
        if (map && next === inherited) return inheritedResult
        if (map && stopReading) {
          stopReading()
          stopReading = undefined
        }
        inherited = next
        return (inheritedResult = map ? mappedQueue() : next)
      }, { name: options.name, ownedWrite: options.ownedWrite, sync: true })
    : createSignal<Queue>(initialNode, { name: options.name, ownedWrite: options.ownedWrite })
  let first = true
  // 首读可以提前选中 pending。同轮后继读取沿用它，等新提交到来再退出预览。
  let preview: { committed: Queue; selected: Queue } | undefined
  // 内部队列观察会长期存活，这个独立入口只统计真正消费值的观察者。
  const observed = options.unobserved && createSignal(undefined, { unobserved: options.unobserved })[0]
  /**
   * 交回依赖链可见的队列，同轮保留首次消费已选中的预览。
   */
  const queue: QueueReader = () => {
    const committed = signal()
    if (preview && (preview.committed === committed || preview.selected === committed)) return preview.selected
    preview = undefined
    return committed
  }
  queue.first = select
  queue.observe = observeUpstream
  // Solid 的消费端交付入口。每次求值仍从队列读取完成值。
  let delivered: Accessor<unknown> | undefined
  // 无计算来源时无需安装；已有来源的安装状态不受本地待办覆盖影响。
  let started = !compute
  // defer 在原生读取内执行算法；外部读到新待办时只安装这个读取入口，避免重入安装。
  let evaluating = false

  /**
   * 首次消费采用当时可见的本地写入或上游待办，此后读取遵循提交时机。
   * follow 为 false 时仅选本地来源，供声明查询保留上游视图的身份。
   */
  function select(follow = true): Queue {
    if (!first) return queue()
    const node = pending && reading ? runWithOwner(null, queue) : queue()
    first = false
    const selected = pending ?? (follow && !map && node !== lastWrite ? upstream?.first?.() : undefined)
    if (!selected || selected === node) return node
    preview = { committed: node, selected }
    return selected
  }

  /**
   * 为裸读、本轮计算和 Solid 消费者交付当前完成值。
   * 只有真实消费者参与 unobserved 通知。交付选项通过原生 memo 生效。
   */
  function read() {
    const observer = getObserver()
    // 嵌套声明查询可能显式 untrack。只有同一读取范围才能建立本轮来源观察。
    if (reading && reading.observer === observer) {
      return value()
    }
    if (!observer && typeof options.equals !== 'function' && !('loadingValue' in options)) {
      return value()
    }
    delivered ??= runWithOwner(owner, () => createMemo(value, { ...options, unobserved: undefined, lazy: true }))
    const result = delivered()
    if (observer) queue.observe?.()
    return result
  }

  /**
   * 消费当前选中的队列，供裸读和原生交付共用。
   */
  function value() {
    return finish(consume(queue, select))
  }

  /**
   * 保持原始来源的持续观察，并取得本次选中队列的完成值。
   * 单项队列直接交付其首项。自动消费者实际读取来源时也经过队列坍缩。
   */
  function finish(node: Queue) {
    if (started) return val(collapse(node))
    let result: unknown
    try {
      result = collapse(node)
    } finally {
      // 本地写入覆盖初始化待办后仍安装原来源；本地步骤等待或失败也不能断开来源。
      if (!started) startReading(node)
    }
    return val(result)
  }

  /**
   * 将来源队列交给原生 Effect 的读取阶段执行，动作阶段只交付数组。
   * 首次消费先安装原始来源，本地覆盖仍可被后续来源变化接管。
   * State 来源通知产生新待办后，下一次实际读取替换原生读取入口，原生依赖随本次分支重新建立。
   * Effect 接管后续异步错误；创建时的失败交回真正消费来源的 defer，保留同步等待与失败语义。
   */
  function startReading(node: Queue) {
    stopReading?.()
    let firstQueue: Queue | undefined = !started && node !== initialNode ? initialNode : node
    started = true
    let failure: { error: unknown } | undefined
    stopReading = runWithOwner(owner, () => createRoot(dispose => {
      createEffect(() => {
        const next = firstQueue ?? defer()
        firstQueue = undefined
        evaluating = true
        try {
          collapse(next)
        } catch (error) {
          failure = { error }
          throw error
        } finally {
          evaluating = false
        }
        return next
      }, { effect: innerRecord, error: error => innerRecord([undefined, () => { throw error }]) }, { defer: true })
      return dispose
    }))
    return failure
  }

  /**
   * 创建等待消费的函数来源队列。来源函数在原生 Effect 的读取阶段执行。
   * 外部消费进入 startReading；它读取同一队列时，evaluating 让本步骤执行来源算法。
   * 原生信号和 State 分支都跟随本次来源读取，旧分支由原生 Effect 释放。
   */
  function defer(): Queue {
    const node: Queue = [undefined, () => {
      if (!evaluating) {
        const failure = startReading(node)
        if (failure) throw failure.error
        return node[0]
      }
      const parent = reading
      reading = { observer: getObserver(), watch }
      queue.observe = observeUpstream
      try {
        const next = compute!()
        // 直接返回 StateView 也要持续跟随它，即使函数体没有读取其当前值。
        const returned = isStateView(next) && queueOf(next)
        if (returned) watch(returned, untrack(returned))
        return next
      } finally {
        reading = parent
      }
    }]
    return node
  }

  /**
   * 消费显式来源的队列后执行映射。mapper 中的读取只取当时的值。
   * 返回动态来源时才持续观察它；上游切换到不同队列或 State 所属作用域释放时退出。
   */
  function mappedQueue(): Queue {
    return [undefined, () => {
      const selected = untrack(upstream!.first ?? upstream!)
      inherited = selected
      const value = val(collapse(selected))
      const result = untrack(() => map!(value))
      if (isStateViewable(result)) {
        const resultQueue = isStateView(result) && queueOf(result)
        stopReading = runWithOwner(owner, () => createRoot(dispose => {
          let first = true
          createMemo(() => {
            // State 的队列发布本身就是更新，读取完成值会提前消费它的待办。
            if (resultQueue) resultQueue()
            else val(result)
            if (!first) innerRecord([result])
            first = false
          }, { sync: true })
          return dispose
        }))
      }
      return result
    }]
  }

  /**
   * 将真实消费者的读取沿上游传递，使最后一个消费者退出时能触发生命周期回调。
   */
  function observeUpstream() {
    observed?.()
    upstream?.observe?.()
  }

  /**
   * 持续观察一个已读取的来源，变化时只登记新的计算待办。
   * consumed 保留首读已经使用的节点，避免该节点随后提交时重复作废同一结果。
   * 调用发生在来源 Effect 的读取阶段，原生作用域负责重算或销毁时清理本轮观察。
   */
  function watch(get: QueueReader, consumed: Queue) {
    let armed = false
    // 通知必须在纯计算阶段登记，消费者同时读取上下游才会看到同一轮结果。
    createMemo(() => {
      const next = get()
      if (armed && next !== consumed) innerRecord(defer())
      consumed = armed ? next : consumed
      armed = true
    }, { sync: true })
    const observe = queue.observe
    queue.observe = () => {
      observe?.()
      get.observe?.()
    }
  }

  /**
   * 接收原生观察交回的队列，替换已被来源更新覆盖的本地待办。
   */
  function innerRecord(node: Queue) {
    pending = undefined
    runWithOwner(null, () => set(node))
  }

  /**
   * 登记本地写入，保留来源后续接管的能力。
   * 函数追加相对更新，直接值替换旧待办。只有已知完成值才在写入阶段比较 equals。
   */
  function write(source: unknown) {
    set(previous => {
      if (isFunction(source)) {
        // 共享前缀直接保存原数组，由 collapse 迭代消费，避免递归或重复执行同一步骤。
        const prefix: Queue = previous.length === 1 ? previous : [undefined, previous]
        pending = prefix.concat(value => untrack(() => source(val(value)))) as Queue
      } else {
        const equals = options.equals ?? isEqual
        const canCompare = equals === isEqual || !isStateViewable(previous[0]) && !isStateViewable(source)
        if (equals && previous.length === 1 && canCompare && equals(previous[0], source)) {
          return previous
        }
        pending = [source]
      }
      lastWrite = pending
      return pending
    })
  }

  /**
   * 取得用于声明判定的原始来源，执行本地待办后仍保留来源实体。
   * 继承状态下交回输入视图本身，使声明查询可以区分来源与来源当前的空值。
   */
  function source() {
    const node = consume(queue, () => select(false))
    return node === inherited && input ? input : collapse(node)
  }

  // 普通 StateView 保留其建立映射时的求值时机。
  if (map && !internal) delivered = createMemo(value)
  return { read, write, source, queue }
}

import { isFunction } from '@edsolater/fnkit'
import {
  createMemo,
  createRoot,
  createSignal,
  getObserver,
  getOwner,
  isEqual,
  runWithOwner,
  untrack,
  type Accessor,
  type MemoOptions,
  type SignalOptions,
} from 'solid-js'
import { val } from './read'
import { isStateViewable } from './source'
import { isStateView, type StateView } from './state-view'
import { collapse, type Queue } from './state-queue'

/** 派生实际读取上游时可先选取已登记的写入，依赖传播沿用已经选取的队列。 */
export type Connection = {
  trackQueue: Accessor<Queue>
  readQueue?: Accessor<Queue>
  readValue: Accessor<unknown>
  observe?: () => void
}
export const connections = new WeakMap<StateView, Connection>()
type DependencyRead = {
  observer: ReturnType<typeof getObserver>
  links?: Map<Connection, Queue>
}
let reading: DependencyRead | undefined

type WritableOptions = Pick<MemoOptions<unknown>, 'name' | 'equals' | 'unobserved'> &
  Pick<SignalOptions<unknown>, 'ownedWrite'>

/** 维护可写 State 当前可见的队列，以及上游提交与本地写入的先后关系。 */
export function createWritableConnection(initialValue: unknown, options: WritableOptions = {}) {
  const { equals = isEqual, unobserved, ownedWrite, name } = options
  const inputView = isStateView(initialValue) ? initialValue : undefined
  const direct = inputView && connections.get(inputView)
  const computed = direct ? undefined
    : isFunction(initialValue) ? connect(initialValue)
    : inputView ? connect(() => inputView._read()) : undefined
  const upstream = direct ?? computed

  let inherited: Queue | undefined
  let pending: Queue | undefined
  let hasSelectedQueue = false
  let preview: { committed: Queue; selected: Queue } | undefined
  const [committedQueue, setQueue] = upstream
    ? createSignal(() => {
        pending = undefined
        return (inherited = upstream.trackQueue())
      }, { ownedWrite, name, sync: true })
    : createSignal<Queue>({ source: initialValue }, { ownedWrite, name })

  const observed = unobserved && createSignal(undefined, { unobserved })[0]
  const connection = {
    trackQueue,
    readQueue,
    get observe() {
      return observed ? observeUpstream : upstream?.observe
    },
    readValue,
    readSource,
    write,
  }

  function trackQueue() {
    const committed = committedQueue()
    if (committed === preview?.committed) return preview.selected
    preview = undefined
    return committed
  }

  function selectQueue(followUpstream: boolean) {
    if (hasSelectedQueue) return trackQueue()
    const current = pending && reading ? runWithOwner(null, trackQueue) : trackQueue()
    hasSelectedQueue = true
    // 首读可使用已登记的写入，并让同轮后继读取复用同一个节点。
    const selected = pending ?? (followUpstream && current === inherited ? upstream?.readQueue?.() : undefined)
    if (!selected || selected === current) return current
    preview = { committed: current, selected }
    return selected
  }

  function readQueue() {
    return selectQueue(true)
  }

  function observeUpstream() {
    observed?.()
    upstream?.observe?.()
  }

  function readValue() {
    const node = trackRead(connection, readQueue)
    // 首次消费启动计算来源的依赖跟踪，实际返回值由选中的待办决定。
    computed?.startTracking()
    return val(collapse(node))
  }

  function readSource() {
    const node = trackRead(connection, () => selectQueue(false))
    return node === inherited && inputView ? inputView : collapse(node)
  }

  function write(value: unknown) {
    setQueue(previous => {
      if (isFunction(value)) {
        return (pending = { previous, step(source) {
          const current = val(source)
          return untrack(() => value(current))
        } })
      }
      if (equals && !previous.step) {
        const old = previous.source
        if ((equals === isEqual || !isStateViewable(old) && !isStateViewable(value)) && equals(old, value)) {
          return previous
        }
      }
      return (pending = { source: value })
    })
  }

  return connection
}

/** 计算来源第一次消费时登记依赖。依赖提交只生成下一次的待办。 */
export function connect(compute: (previous: unknown) => unknown, upstream?: Connection) {
  const owner = getOwner()
  const [dependencies, register] = createSignal<Map<Connection, Queue> | undefined>(undefined, { ownedWrite: true })
  let generation: { input: Queue | undefined; node: Queue }
  let release: (() => void) | undefined
  let startInitial: (() => void) | undefined
  const [trackQueue, invalidate] = createSignal(() => {
    const input = upstream?.trackQueue()
    let changed = input !== generation?.input
    const links = dependencies()
    if (links) {
      for (const [link, prior] of links) {
        const next = link.trackQueue()
        if (next === prior) continue
        links.set(link, next)
        changed = true
      }
    }
    if (!generation || changed) generation = defer(input)
    return generation.node
  }, { ownedWrite: true, sync: true })
  const connection: Connection & { startTracking(): void } = {
    trackQueue,
    readValue() {
      return val(collapse(trackRead(connection)))
    },
    startTracking() {
      startInitial?.()
    },
  }

  function defer(input?: Queue) {
    let read: Accessor<Queue> | undefined
    const node: Queue = {
      previous: upstream?.readQueue ? () => {
        return (frame.input = untrack(upstream.readQueue!))
      } : input,
      step(previous) {
        return start(previous)().source
      },
    }
    const frame = { input, node }
    if (!upstream && !generation) startInitial = () => { start(undefined) }
    function start(previous: unknown) {
      read ??= runWithOwner(owner, () => {
        release?.()
        return createRoot(dispose => {
          release = dispose
          let readOnce = false
          return createMemo(() => {
            if (readOnce && generation !== frame) return frame.node
            const parent = reading
            const current: DependencyRead = { observer: getObserver() }
            reading = current
            try {
              const source = compute(previous)
              const linked = isStateView(source) && connections.get(source)
              if (linked) (current.links ??= new Map()).set(linked, untrack(linked.trackQueue))
              // UIKit 依赖按队列传播。首次读取中遇到的原生读取由 Solid 持续跟踪。
              if (readOnce) invalidate(frame.node = { source })
              else {
                node.source = source
                readOnce = true
              }
              return frame.node
            } finally {
              reading = parent
              const { links } = current
              if (links || untrack(dependencies)) register(links)
              connection.observe = observeDependencies(links, upstream)
            }
          }, { sync: true })
        })
      })
      startInitial = undefined
      return read
    }
    return frame
  }

  return connection
}

function observeDependencies(links: Map<Connection, Queue> | undefined, upstream: Connection | undefined) {
  function observe() {
    if (links) {
      for (const link of links.keys()) link.observe?.()
    }
    upstream?.observe?.()
  }
  if (upstream?.observe) return observe
  if (links) {
    for (const link of links.keys()) {
      if (link.observe) return observe
    }
  }
}

/** 使用 Solid 交付完成值。内部依赖直接消费队列以登记上游。 */
export function readConnection(link: Connection, options: MemoOptions<unknown> = {}) {
  const owner = getOwner()
  const consume = link.readValue
  const hasDeliveryOptions = typeof options.equals === 'function' || 'loadingValue' in options
  let consumer: Accessor<unknown> | undefined
  return () => {
    const observer = getObserver()
    if (reading && observer === reading.observer) return consume()
    if (observer || hasDeliveryOptions) {
      consumer ??= runWithOwner(owner, () => createMemo(consume, { ...options, unobserved: undefined, lazy: true }))
      const value = consumer()
      if (observer) link.observe?.()
      return value
    }
    return consume()
  }
}

function trackRead(link: Connection, select = link.trackQueue) {
  if (reading && getObserver() === reading.observer) {
    const current = reading
    const node = untrack(select)
    const links = current.links ??= new Map()
    links.set(link, node)
    return node
  }
  return select()
}

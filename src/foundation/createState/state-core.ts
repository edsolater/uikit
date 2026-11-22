/**
 * State 的写入、读取和交付主线。
 * 本模块拥有当前值、尚待接管的更新及当前范围的提交资格；
 * 来源连接归 Origin，固定范围的执行与等待归 Range。
 */
import { EventEmitter, isFunction } from '@edsolater/fnkit'
import {
  createMemo,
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
} from 'solid-js'
import type { StateOptions } from './state'
import { isPromiseLike } from './promise-like'
import {
  collectState,
  createStateOrigin,
  type OriginSeed,
} from './state-origin'
import {
  createStateRange,
  type StateRange,
  type StateUpdate,
} from './state-range'
import { isState } from './state-node'

/** 完成值使用同一个盒交给原生展示端，保留对象和函数本身的身份。 */
type Value = { value: unknown }

/**
 * 组合 State 的公开行为，下面依次是写入登记、范围接管、值读取和切片交付。
 * 旧范围可以独立完成，只有仍为 pending 的范围能提交当前值。
 */
export function createStateCore(
  initial: unknown,
  options: StateOptions<unknown>,
  map?: (value: any) => unknown,
) {
  const owner = getOwner()
  const [queue, setQueue] = createSignal<StateUpdate[]>([], {
    equals: false,
    ownedWrite: options.ownedWrite,
  })
  const events = new EventEmitter<{
    changed: [read: () => unknown]
    invalidated: []
  }>()
  let current: Value | undefined =
    isState(initial) || isFunction(initial) || isPromiseLike(initial)
      ? undefined
      : { value: initial }
  let pending: StateRange | { source: unknown } | undefined = isPromiseLike(
    initial,
  )
    ? { source: initial }
    : undefined
  let declared = initial
  let consumedSeed: OriginSeed | undefined
  let native: Accessor<Value> | undefined,
    setNative: ((value: Value) => unknown) | undefined
  let delivery: Accessor<unknown> | undefined
  const origin = createStateOrigin(initial, map, {
    owner,
    invalidation: queue,
    invalidate,
    resume,
  })
  if (owner) onCleanup(() => events.removeAllListeners())

  /**
   * 相对函数只入队；绝对来源清除旧待办，成立的写入同步推送未求值 getter。
   */
  function write(source: unknown) {
    let accepted = true
    setQueue(updates => {
      if (isFunction(source))
        updates.push({ run: source as StateUpdate['run'] })
      else {
        const equals = options.equals ?? isEqual
        if (
          !isState(source) &&
          !isPromiseLike(source) &&
          current &&
          (!pending || currentRange()?.finished) &&
          !updates.length &&
          equals &&
          equals(current.value, source)
        ) {
          accepted = false
          return updates
        }
        origin.override(source)
        consumedSeed = undefined
        declared = source
        pending =
          isState(source) || isPromiseLike(source) ? { source } : undefined
        if (!pending) commit(source)
        updates.length = 0
      }
      return updates
    })
    if (accepted) {
      events.emit('changed', [read])
      events.emit('invalidated', [])
    }
  }

  /**
   * 来源变化只登记失效，直到下次读取才建立和消费新范围。
   */
  function invalidate() {
    runWithOwner(null, () =>
      setQueue(updates => {
        updates.length = 0
        return updates
      }),
    )
    events.emit('invalidated', [])
  }

  /**
   * 同一次范围的恢复只唤醒本节点，不把完成进度广播成新的来源输入。
   */
  function resume() {
    runWithOwner(null, () => setQueue(updates => updates))
  }

  /**
   * 切下此刻已登记的来源与更新，不推进 updater；初始来源在 prepare 中按需计算。
   * 稳定种子只用来识别同一来源已被接管，不比较业务结果。
   */
  function capture(): StateRange | undefined {
    queue()
    const seed = origin.prepare(Boolean(current))
    if (seed && seed !== consumedSeed) {
      consumedSeed = seed
      pending = range(seed.updates, undefined, seed.begin)
    }
    if (pending && !('read' in pending)) {
      const source = pending.source
      pending = range([{ run: () => source }])
    }
    const updates = untrack(queue)
    if (updates.length) pending = range(updates.splice(0), currentRange())
    return currentRange()
  }

  /**
   * 将固定范围的进度接回宿主；旧范围没有改写当前值或来源的资格。
   */
  function range(
    updates: StateUpdate[],
    previous?: StateRange,
    begin?: Accessor<unknown>,
  ): StateRange {
    return createStateRange(updates, current?.value, {
      owner,
      previous,
      begin,
      progress(selected, value, source) {
        if (pending !== selected) return
        declared = source
        commit(value)
        if (isState(source)) origin.follow(source)
      },
    })
  }

  /**
   * 取得已经接管的范围，尚未消费的绝对来源只保留其引用。
   */
  function currentRange(): StateRange | undefined {
    return pending && 'read' in pending ? pending : undefined
  }

  /**
   * 来源计算连接严格范围；普通消费者通过原生 memo 读取完成前缀。
   * 已知限制：异步完成值有时会向自动消费者交付两次，例如 2→4→4；
   * 历史插件也可能记录这次重复交付。范围内业务步骤仍共享同一次结果。
   */
  function read(): unknown {
    if (collectState(core)) {
      const selected = runWithOwner(null, capture)
      return selected ? selected.read() : runWithOwner(null, readCurrent)
    }
    if (!getObserver()) return readCurrent()
    delivery ??= runWithOwner(owner, () =>
      createMemo(readCurrent, { ...options, lazy: true }),
    )
    return latest(delivery)
  }

  /**
   * 无待办时直接交完成值；活跃范围只推进可完成前缀，并保留原生等待链。
   */
  function readCurrent(): unknown {
    const updates = queue()
    if (
      current &&
      !origin.dirty &&
      origin.seed === consumedSeed &&
      !updates.length &&
      (!pending || currentRange()?.finished)
    )
      return current.value
    const selected = untrack(capture)
    const first = selected?.readPrefix()
    if (selected && !selected.finished && current) {
      attach()
      if (first) resume()
    }
    if (!native) return current ? current.value : selected?.read()
    if (currentRange() && !currentRange()!.finished) latest(native)
    else untrack(() => latest(native!))
    queue()
    return current ? current.value : latest(native).value
  }

  /**
   * 当前范围每次完成一项就提交完成值；已接入的原生展示端同步收到同一个盒。
   */
  function commit(value: unknown) {
    const equals = options.equals ?? isEqual
    if (current && equals && equals(current.value, value)) return
    current = { value }
    setNative?.(current)
  }

  /**
   * 只有真实等待才接入原生展示端；已完成前缀与固定范围的 pending 同时可观察。
   */
  function attach() {
    if (native) return
    let seeded = false
    ;[native, setNative] = runWithOwner(origin.disposed ? null : owner, () =>
      createSignal<Value>(
        () => {
          queue()
          if (!seeded && current) {
            seeded = true
            return current
          }
          const selected = currentRange()
          if (selected && !selected.finished) selected.read()
          return current!
        },
        { ...options, ownedWrite: true, equals: false },
      ),
    )
  }

  /**
   * slice 只等待捕获的固定范围，不回等可被后续写入替换的展示端。
   */
  function slice(): Promise<unknown> {
    let selected: StateRange | undefined,
      captured = false
    return runWithOwner(null, () =>
      resolve(() => {
        if (!captured) {
          selected = capture()
          captured = true
        }
        return selected ? selected.read() : current?.value
      }),
    )
  }

  /**
   * 元信息查询取得末项原始来源，与普通读共享同一次业务求值结果。
   */
  function source(): unknown {
    const tracked = collectState(core)
    return tracked ? runWithOwner(null, declaration) : declaration()
  }

  /**
   * 只有函数来源或排队更新需要推进声明；直接声明保留原实体身份。
   */
  function declaration(): unknown {
    queue()
    if (!untrack(queue).length && !origin.readsSource) return declared
    const selected = capture()
    return selected ? selected.readSource() : declared
  }

  /**
   * 显式监听只交 getter，注册、取消和批量清理由 FNKit 管理。
   */
  function subscribe(callback: (read: () => unknown) => void) {
    return events.on('changed', callback)
  }

  /**
   * 相邻 State 监听来源登记与完成，不经公开订阅重新执行业务函数。
   */
  function watch(callback: () => void) {
    return events.on('invalidated', callback)
  }

  const core = { write, capture, read, slice, source, subscribe, watch }
  return core
}

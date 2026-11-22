/**
 * State 初始来源的按需计算与连接生命周期。
 * 追踪、来源缓存、直属订阅和成功返回的 State 都由本领域拥有。
 */
import { isFunction, type Subscription } from '@edsolater/fnkit'
import {
  createReaction,
  createRoot,
  getObserver,
  NotReadyError,
  onCleanup,
  runWithOwner,
  untrack,
  type Accessor,
  type Owner,
} from 'solid-js'
import { isPromiseLike } from './promise-like'
import { isState, stateNode, type StateNode } from './state-node'
import type { State } from './state'
import type { StateUpdate } from './state-range'

/**
 * 一次来源更新交出的稳定种子；身份只判断是否已被接管，不比较业务值。
 */
export type OriginSeed = {
  updates: StateUpdate[]
  begin?: Accessor<unknown>
}

type Collection = {
  nodes: Set<StateNode>
  observer: ReturnType<typeof getObserver>
}
let collecting: Collection | undefined

/**
 * 只在初始化函数本身的原生追踪域收集直属 State。
 * 原生 untrack 与 runWithOwner 离开该域后，读取不会建立来源边。
 */
export function collectState(node: StateNode): boolean {
  if (!collecting || collecting.observer !== getObserver()) return false
  collecting.nodes.add(node)
  return true
}

type OriginOptions = {
  owner: Owner | null
  invalidation: Accessor<unknown>
  invalidate(): void
  resume(): void
}

/**
 * 创建来源生命周期，首次和失效消费在 prepare 中计算，挂起恢复由原生追踪续接。
 * 对外只交出稳定种子和失效通知，不持有宿主 current、pending 或队列。
 */
export function createStateOrigin(
  initial: unknown,
  map: ((value: any) => unknown) | undefined,
  options: OriginOptions,
) {
  const initialState = isState(initial) ? initial : undefined
  const initialize =
    !initialState && !isPromiseLike(initial) && isFunction(initial)
      ? (initial as () => unknown)
      : undefined
  let dirty = Boolean(initialState || initialize),
    local = false,
    disposed = false
  let tracking = false,
    stopTracking: (() => void) | undefined
  let result: { value: unknown } | { error: unknown } | undefined
  let inputs: Subscription[] = []
  let returned: State | undefined, stopReturned: Subscription | undefined
  let seed: OriginSeed | undefined

  if (initialState) inputs.push(stateNode(initialState).watch(invalidate))
  if (options.owner) onCleanup(dispose)

  /**
   * 失效只登记下次读取，不在上游通知中执行用户函数。
   */
  function invalidate() {
    if (disposed) return
    dirty = true
    local = false
    seed = undefined
    options.invalidate()
  }

  /**
   * 返回 State 的工厂成功后只跟随该 State，不重跑工厂。
   */
  function follow(source: unknown) {
    const next = isState(source) && source !== initialState ? source : undefined
    if (next === returned) return
    stopReturned?.unsubscribe()
    returned = next
    stopReturned =
      next &&
      stateNode(next).watch(() => {
        if (disposed) return
        local = false
        seed = { updates: [{ run: () => next }] }
        options.invalidate()
      })
  }

  /**
   * 原生 Reaction 只负责来源追踪、挂起恢复与失效通知。
   */
  function trackSource() {
    stopTracking?.()
    tracking = true
    runWithOwner(options.owner, () =>
      createRoot(disposeTracking => {
        stopTracking = disposeTracking
        let first = true,
          resumed = false
        const track = createReaction({
          effect: () => {
            if (resumed) resumed = false
            else invalidate()
          },
          error: error => {
            result = { error }
            dirty = false
            options.resume()
          },
        })
        track(() => {
          const waiting =
            result && 'error' in result && result.error instanceof NotReadyError
          if (!first && result && !waiting) return
          const recovering = !first && waiting
          first = false
          inputs.forEach(input => input.unsubscribe())
          const nodes = new Set<StateNode>(),
            parent = collecting
          collecting = { nodes, observer: getObserver() }
          try {
            result = { value: initialize!() }
            dirty = false
            resumed = Boolean(recovering)
            if (waiting) options.resume()
          } catch (error) {
            result = { error }
            dirty = false
            if (waiting && !(error instanceof NotReadyError)) options.resume()
            if (error instanceof NotReadyError) throw error
          } finally {
            collecting = parent
            inputs = [...nodes].map(node => node.watch(invalidate))
          }
        })
      }),
    )
  }

  /**
   * 缓存等待从范围的原生起点传播，成功起点不再订阅可变失效端。
   */
  function begin(): unknown {
    const current = result!
    if ('error' in current) {
      if (current.error instanceof NotReadyError) options.invalidation()
      throw current.error
    }
    follow(current.value)
    return current.value
  }

  /**
   * 准备本次来源，不消费已交出的种子，也不复用旧范围的写入资格。
   */
  function prepare(hasCurrent: boolean): OriginSeed | undefined {
    if (disposed) return undefined
    if (local) {
      if (initialize && !tracking) {
        trackSource()
        if (result && 'value' in result) follow(result.value)
      }
      return undefined
    }
    if (initialState && dirty) {
      const selected = stateNode(initialState).capture()
      const strict = () => (selected ? selected.read() : initialState._read())
      const updates: StateUpdate[] = []
      let completed = true,
        prefix: unknown
      try {
        prefix = strict()
      } catch (error) {
        if (!(error instanceof NotReadyError)) throw error
        completed = false
        if (!hasCurrent && map) {
          try {
            const value = initialState._read()
            updates.push({ run: () => untrack(() => map(value)) })
          } catch (waiting) {
            if (!(waiting instanceof NotReadyError)) throw waiting
          }
        }
      }
      if (completed)
        updates.push({
          run: () => (map ? untrack(() => map(prefix)) : initialState),
        })
      else {
        updates.push({ run: () => initialState, selected })
        if (map) updates.push({ run: value => untrack(() => map(value)) })
      }
      seed = { updates }
      dirty = false
    } else if (initialize) {
      if (!tracking || dirty) {
        seed = undefined
        trackSource()
      }
      seed ??= { updates: [], begin }
    }
    return seed
  }

  /**
   * 本地绝对写入暂停初始来源，后续真实上游更新仍可重新接管。
   */
  function override(source: unknown) {
    if (initialize && result) dirty = false
    local = true
    seed = undefined
    if (isState(source)) follow(source)
  }

  /**
   * 作用域退出后取消直属来源、返回来源与原生追踪，不撤回已交出的范围。
   */
  function dispose() {
    disposed = true
    inputs.forEach(input => input.unsubscribe())
    stopReturned?.unsubscribe()
    stopTracking?.()
  }

  return {
    prepare,
    override,
    follow,
    dispose,
    get dirty() {
      return dirty
    },
    get seed() {
      return seed
    },
    get disposed() {
      return disposed
    },
    get readsSource() {
      return Boolean(initialize && !local)
    },
  }
}

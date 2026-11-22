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
import {
  getCompletionReader,
  onInputInvalidated,
} from './state-source'
import { isState, type State } from './state'
import type { UpdateStep } from './state-range'

/**
 * 同一次来源更新共享这份步骤描述，Core 按身份识别是否已接管。
 */
export type InputUpdate = {
  /** 这次输入变化需要执行的步骤。 */
  updates: UpdateStep[]

  /** 初始化路径的首项结果入口。 */
  readInitializerResult?: Accessor<unknown>
}

/** 一次初始化求值的依赖收集记录。 */
type Collection = {
  /** 该次求值实际读到的直属 State。 */
  states: Set<State>

  /** 执行该初始化函数的 Solid 观察者，用于识别追踪边界。 */
  observer: ReturnType<typeof getObserver>
}

/** 当前正在收集依赖的初始化求值，进入嵌套求值时暂存外层记录。 */
let collecting: Collection | undefined

/**
 * 只在初始化函数本身的原生追踪域收集直属 State。
 * 原生 untrack 与 runWithOwner 离开该域后，读取不会建立来源边。
 */
export function collectState(state: State): boolean {
  if (!collecting || collecting.observer !== getObserver()) return false
  collecting.states.add(state)
  return true
}

/** 宿主 State 提供的作用域和更新通知入口。 */
type InputTrackerOptions = {
  /** 宿主 State 的创建作用域。 */
  owner: Owner | null

  /** 挂起的初始化结果用来跟踪恢复通知的读端。 */
  invalidation: Accessor<unknown>

  /**
   * 输入变化时通知宿主登记一次新工作。
   */
  invalidate(): void

  /**
   * 同一次等待恢复时唤醒宿主读取。
   */
  resume(): void
}

/**
 * 创建 State 的输入追踪器。来源变化时登记失效，读取时准备本次来源更新。
 * 向宿主交付来源更新及失效通知。
 */
export function createStateInputTracker(
  initial: unknown,
  map: ((value: any) => unknown) | undefined,
  options: InputTrackerOptions,
) {
  /** 创建时直接给出的上游 State。 */
  const initialState = isState(initial) ? initial : undefined

  /** 创建时交给本实例按需执行的初始化函数。 */
  const initialize =
    !initialState && !isPromiseLike(initial) && isFunction(initial)
      ? (initial as () => unknown)
      : undefined

  /** 当前输入是否有待重新求值的工作。 */
  let dirty = Boolean(initialState || initialize)

  /** 本地写入是否暂时接管输入。 */
  let local = false

  /** 此追踪器的所属作用域是否已释放。 */
  let disposed = false

  /** 初始化函数的原生追踪是否已经建立。 */
  let tracking = false

  /** 释放当前原生追踪作用域的函数。 */
  let stopTracking: (() => void) | undefined

  /** 最近一次初始化求值的返回值或原始错误。 */
  let result: {
    /** 初始化函数本次交付的结果。 */
    value: unknown
  } | {
    /** 初始化函数抛出的原始错误或等待信号。 */
    error: unknown
  } | undefined

  /** 当前直属输入的失效订阅。 */
  let inputs: Subscription[] = []

  /** 当前跟随的结果 State。 */
  let returned: State | undefined

  /** 当前结果 State 的失效订阅。 */
  let stopReturned: Subscription | undefined

  /** 最近一次准备好的输入更新，供重复读取共享同一份步骤。 */
  let inputUpdate: InputUpdate | undefined

  if (initialState) inputs.push(initialState[onInputInvalidated](invalidate))
  if (options.owner) onCleanup(dispose)

  /**
   * 失效只登记下次读取，不在上游通知中执行用户函数。
   */
  function invalidate() {
    if (disposed) return
    dirty = true
    local = false
    inputUpdate = undefined
    options.invalidate()
  }

  /**
   * 返回 State 的工厂成功后只跟随该 State，不重跑工厂。
   */
  function follow(result: unknown) {
    /** 本次应跟随的 State。直接传入的初始 State 已另行订阅。 */
    const next = isState(result) && result !== initialState ? result : undefined

    if (next === returned) return
    stopReturned?.unsubscribe()
    returned = next
    stopReturned =
      next &&
      next[onInputInvalidated](() => {
        if (disposed) return
        local = false
        inputUpdate = { updates: [{ run: () => next }] }
        options.invalidate()
      })
  }

  /**
   * 原生 Reaction 只负责来源追踪、挂起恢复与失效通知。
   */
  function trackInitializer() {
    stopTracking?.()
    tracking = true
    runWithOwner(options.owner, () =>
      createRoot(disposeTracking => {
        stopTracking = disposeTracking

        /** 当前原生追踪是否尚未运行。 */
        let first = true

        /** 本轮通知是否源于同一次挂起的恢复。 */
        let resumed = false

        /** 登记初始化依赖及其下一次失效的原生入口。 */
        const track = createReaction({
          /**
           * 在依赖变化时登记更新。同一次异步恢复已经处理过时，清掉恢复标记。
           */
          effect: () => {
            if (resumed) resumed = false
            else invalidate()
          },

          /**
           * 保存初始化错误并唤醒宿主，让下一次读取交付原始错误。
           */
          error: error => {
            result = { error }
            dirty = false
            options.resume()
          },
        })
        track(() => {
          /** 上一次求值是否因原生 NotReady 而挂起。 */
          const waiting =
            result && 'error' in result && result.error instanceof NotReadyError
          if (!first && result && !waiting) return

          /** 本次是否在首次运行之后恢复挂起的求值。 */
          const recovering = !first && waiting
          first = false
          inputs.forEach(input => input.unsubscribe())

          /** 本次初始化执行实际读取的直属 State。 */
          const states = new Set<State>()

          /** 嵌套初始化完成后需要恢复的外层收集记录。 */
          const parent = collecting
          collecting = { states, observer: getObserver() }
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
            inputs = [...states].map(state =>
              state[onInputInvalidated](invalidate),
            )
          }
        })
      }),
    )
  }

  /**
   * 读取已追踪的初始化结果。挂起时订阅恢复通知，成功时跟随返回的 State。
   */
  function readInitializerResult(): unknown {
    /** 最近一次初始化结果，用于交付值或传播原始错误。 */
    const current = result!

    if ('error' in current) {
      if (current.error instanceof NotReadyError) options.invalidation()
      throw current.error
    }
    follow(current.value)
    return current.value
  }

  /**
   * 按需准备来源更新。再次读取同一次更新时，返回同一份步骤描述。
   */
  function prepareInputUpdate(hasCurrent: boolean): InputUpdate | undefined {
    if (disposed) return undefined
    if (local) {
      if (initialize && !tracking) {
        trackInitializer()
        if (result && 'value' in result) follow(result.value)
      }
      return undefined
    }
    if (initialState && dirty) {
      /** 上游为本次更新选定的完整结果读端。 */
      const readCompletion = initialState[getCompletionReader]()

      /** 交给宿主接管的更新步骤，包含必要的等待和映射。 */
      const updates: UpdateStep[] = []

      /** 本次读取是否已取得上游完整值。 */
      let completed = true

      /** 上游本次读取交付的完成值。 */
      let prefix: unknown
      try {
        prefix = readCompletion ? readCompletion() : initialState._read()
      } catch (error) {
        if (!(error instanceof NotReadyError)) throw error
        completed = false
        if (!hasCurrent && map) {
          try {
            /** 上游仍有等待时，映射可以先使用的现有完成值。 */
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
        updates.push({ run: () => initialState, readCompletion })
        if (map) updates.push({ run: value => untrack(() => map(value)) })
      }
      inputUpdate = { updates }
      dirty = false
    } else if (initialize) {
      if (!tracking || dirty) {
        inputUpdate = undefined
        trackInitializer()
      }
      inputUpdate ??= { updates: [], readInitializerResult }
    }
    return inputUpdate
  }

  /**
   * 本地绝对写入暂停初始来源，后续真实上游更新仍可重新接管。
   */
  function override(input: unknown) {
    if (initialize && result) dirty = false
    local = true
    inputUpdate = undefined
    if (isState(input)) follow(input)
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
    prepareInputUpdate,
    override,
    follow,

    /**
     * 判断宿主已接管的更新之后，是否还有需要重新求值或接管的输入。
     */
    hasUnconsumedUpdate(consumed: InputUpdate | undefined) {
      return dirty || inputUpdate !== consumed
    },

    /**
     * 判断当前声明是否仍由初始化函数提供。
     */
    usesInitializer() {
      return Boolean(initialize && !local)
    },
  }
}

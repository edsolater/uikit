/**
 * 这个文件负责把已经归一好的 on 声明注册成真实 DOM listener。
 * 它只处理监听器生命周期、cleanup 时序和 Web API 桥接，不负责声明形状解析。
 */
import {
  toSingleListenerDiscriptorPairs,
  type EventListenerDeclaration,
  type EventListenerDiscriptorPair,
} from './event-declarations'

export type EventKey = keyof GlobalEventHandlersEventMap

/**
 * 解绑监听器时清理资源。
 */
export type CleanupCallback = () => void

export type CancelEventListenerOptions = {
  /**
   * cancel() 时要不要跳过 cleanup。
   * cleanup 分两层：
   * - global：监听器生命周期级别，挂载后固定，停止监听时执行。
   * - local：单次事件触发级别，每次 callback 返回的 cleanup 都可能不同。
   *
   * 取值规则：
   * - `true`：global / local 两层都跳过。
   * - `false | undefined`：两层都照常执行。
   * - `'global'`：只跳过注册级 cleanup。
   * - `'local'`：只跳过单次事件级 cleanup。
   */
  avoidCleanup?: boolean | 'local' | 'global'
}

/**
 * 处理节点事件。
 * @param payload - 原始事件、当前节点和事件控制方法
 * @returns 可省略的本轮清理函数。通常在下次触发前或解绑时执行。若回调返回时已有新一轮开始或监听已停止，除非取消时指定跳过，否则立即执行
 */
export type EventCallback<K extends EventKey> = (payload: {
  event: GlobalEventHandlersEventMap[K]

  element: HTMLElement

  /**
   * 立刻停止当前监听器，默认执行解绑清理。重复取消时以首次选项为准。
   * @param options - 控制解绑时是否执行清理
   */
  cancel: (options?: CancelEventListenerOptions) => void

  /** 阻止默认行为（只是桥接 Web API）。 */
  preventDefault: () => void
}) => void | CleanupCallback

export interface ListenerDiscriptor<K extends EventKey> {
  /* 触发一次后自动移除，并在解绑时执行 cleanup。 */
  once?: boolean

  /** 是否在捕获阶段监听  */
  capture?: boolean

  /**
   * 需要在回调里调用 preventDefault() 时设为 false。
   * 默认值为 true，监听器不会对浏览器造成阻塞。
   */
  passive?: boolean

  /** 阻止事件继续冒泡到祖先，放在这里是为了更声明式。 */
  stopPropagation?: boolean

  callback: EventCallback<K>

  /**
   * 注册级 cleanup。
   * 它在 listener 挂载时就已经固定，停止监听时会执行。
   * 这不替代 callback 返回的 local cleanup；两层 cleanup 会并存。
   */
  cleanup?: () => void
}

/**
 * 把 avoidCleanup 解释成针对某一层 cleanup 的最终布尔判定。
 * 这样 stopListening 和 cancel 后的补跑逻辑都能共享同一套规则。
 * @param avoidCleanup - 指定哪些清理可以跳过
 * @param cleanupLevel - 本次要清理的层级
 * @returns 当前层是否跳过清理
 */
function shouldAvoidCleanup(
  avoidCleanup: CancelEventListenerOptions['avoidCleanup'],
  cleanupLevel: 'local' | 'global',
) {
  return avoidCleanup === true || avoidCleanup === cleanupLevel
}

/**
 * 按顺序执行事件处理或清理动作，全部执行后再抛出错误。
 * @param actions - 本次要执行的动作，可省略无需执行的位置
 * @throws 只有一个错误时原样抛出，有多个时以 AggregateError 保留全部错误
 * @example
 * runListenerActions([releaseListener, releaseResource]) // 两项都会执行
 */
function runListenerActions(actions: readonly (CleanupCallback | undefined)[]) {
  let errors: unknown[] | undefined
  for (const action of actions) {
    try {
      action?.()
    } catch (error) {
      (errors ??= []).push(error)
    }
  }
  if (!errors) return
  throw errors.length === 1 ? errors[0] : new AggregateError(errors, '事件监听器执行失败')
}

/**
 * 消费 Dode 按身份交付的单条声明，注册监听并共同回收该声明的资源。
 * @param element - 接收事件的节点
 * @param eventListeners - 要注册的事件声明
 * @returns 移除这组监听的函数，执行全部清理后再交付错误
 */
export function consumeEventListeners(
  element: HTMLElement,
  eventListeners: NonNullable<EventListenerDeclaration>,
): () => void {
  const pairs = toSingleListenerDiscriptorPairs(eventListeners)
  // 单个监听器已经拥有完整清理，直接交回即可；只有多项才需要组合清理。
  if (pairs.length === 1) return registerEventListener(element, pairs[0])
  const cleanups = pairs.map(pair => registerEventListener(element, pair))
  return () => runListenerActions(cleanups)
}

/**
 * 注册一个原生事件监听器，返回解绑与清理函数。
 * 默认解绑时先执行注册时的 cleanup，再执行上次回调留下的清理函数。
 * @param element - 事件目标
 * @param pair - 事件名和回调配置
 * @returns 停止监听的入口
 * @example
 * const stop = registerEventListener(element, pair) // 调用 stop() 解除监听
 */
function registerEventListener<K extends EventKey>(
  element: HTMLElement,
  pair: EventListenerDiscriptorPair<K>,
) {
  const [eventName, descriptor] = pair
  // 注册级 cleanup 从监听器创建时就固定下来了，整个 listener 生命周期都指向同一个东西。
  const globalCleanup = descriptor.cleanup

  // DOM 原生 listener options；passive 默认为 true，避免监听器平白阻塞浏览器默认行为。
  const options = {
    once: descriptor.once,
    capture: descriptor.capture,
    passive: descriptor.passive ?? true,
  }

  // callback 返回的是单次事件的 local cleanup；它每一轮都可能不一样。
  // 这里缓存“上一轮事件留下的 local cleanup”，供下一轮事件前或最终停止监听时执行。
  let pendingLocalCleanup: CleanupCallback | undefined
  // 最近开始的派发拥有待清理位置，包括从回调或清理函数同步触发的派发。
  let latestRound = 0

  // once 监听由浏览器提前移除，但仍需在本轮回调后释放资源。
  let isListening = true

  /**
   * 取走上次事件留下的清理任务，防止重复执行。
   * @returns 上次事件留下的清理函数，或 undefined
   */
  const takePendingLocalCleanup = () => {
    const localCleanup = pendingLocalCleanup
    pendingLocalCleanup = undefined
    return localCleanup
  }

  /**
   * 所有“停止监听”的入口都走这里：手动 cancel、once 自动移除、Solid 组件卸载。
   * 默认执行监听器的全局清理，再执行最后一次事件留下的局部清理。
   * @param stopOptions - 停止时要跳过的清理
   * @example
   * stopListening() // 注销监听并执行清理
   */
  const stopListening = (stopOptions?: CancelEventListenerOptions) => {
    if (!isListening) return

    const avoidCleanup = stopOptions?.avoidCleanup
    isListening = false
    element.removeEventListener(eventName, listener, options)

    const localCleanup = takePendingLocalCleanup()
    runListenerActions([
      shouldAvoidCleanup(avoidCleanup, 'global') ? undefined : globalCleanup,
      shouldAvoidCleanup(avoidCleanup, 'local') ? undefined : localCleanup,
    ])
  }

  /**
   * 运行事件回调，先处理上次事件留下的清理任务。
   * @param event - 本次原生事件
   * @example
   * handleEvent(event) // 回调收到当前事件
   */
  const handleEvent = (event: Event) => {
    const round = ++latestRound
    // 只记录“当前这一次事件”里是否显式要求跳过 local cleanup，不把这个状态扩散到 listener 生命周期外。
    let avoidCurrentLocalCleanup = false

    // 让声明式的 stopPropagation 落在注册层，而不是要求业务回调每次自己写。
    if (descriptor.stopPropagation) {
      event.stopPropagation()
    }

    // 正常事件语义里，先清掉上一次事件留下的 local cleanup，再进入这一次回调。
    takePendingLocalCleanup()?.()

    // 这里桥接回业务层的只有 4 个东西：原始事件、元素、取消监听、阻止默认行为。
    const localCleanup = descriptor.callback({
      event: event as GlobalEventHandlersEventMap[K],
      element,
      // 停止后续监听，按选项决定是否清理当前回调
      cancel: stopOptions => {
        if (!isListening) return
        avoidCurrentLocalCleanup = shouldAvoidCleanup(
          stopOptions?.avoidCleanup,
          'local',
        )
        stopListening(stopOptions)
      },
      preventDefault: () => event.preventDefault(),
    })

    if (!localCleanup) return
    if (isListening && round === latestRound) {
      pendingLocalCleanup = localCleanup
      return
    }
    // 监听已停止或内层已接管待清理位置，本轮直接执行仍需执行的清理。
    if (!avoidCurrentLocalCleanup) localCleanup()
  }

  /** 一次性监听在当前轮收尾，即使事件回调抛错也清理注册资源。 */
  const listener = options.once
    ? (event: Event) => runListenerActions([() => handleEvent(event), stopListening])
    : handleEvent
  element.addEventListener(eventName, listener, options)

  // 组件生命周期结束时，和手动 cancel 一样走同一条解绑路径。
  return () => stopListening()
}

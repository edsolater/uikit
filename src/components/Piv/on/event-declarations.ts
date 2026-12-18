/**
 * 这个文件定义 Piv 的 on 声明协议，并把 descriptor、pair、record 归一成统一事件声明。
 * 它只负责声明形状和复杂 on 输入管理，不负责真实 DOM listener 注册。
 */
import {
  isArray,
  isCallable,
  isString,
  notUndefined,
  toArray,
  type MayArray,
} from '@edsolater/fnkit'
import type {
  ListenerDiscriptor,
  EventCallback,
  EventKey,
} from './event-listeners'

interface EventListenerDiscriptor<
  K extends EventKey = EventKey,
> extends ListenerDiscriptor<K> {
  event: K
}

export type EventListenerInput<K extends EventKey> = MayArray<
  ListenerDiscriptor<K> | EventCallback<K> | undefined
>

/**
 * 【工具函数】
 * 创建一个完整的事件声明对象，方便用户在业务层复用
 * @param event - 事件名
 * @param callback - 事件触发时执行
 * @param options - 监听和清理选项
 * @returns 可重复注册的事件声明
 */
export function createEventListenerDiscriptor<K extends EventKey>(
  event: K,
  callback: EventCallback<K>,
  options?: Omit<ListenerDiscriptor<K>, 'callback'>,
): EventListenerDiscriptor<K> {
  return {
    event,
    callback,
    ...options,
  }
}

/**
 * 判断对象能否直接当作事件声明。
 * @param obj - 待检查的声明
 * @returns 是否带有事件名和回调
 */
function isEventListenerDiscriptor<K extends EventKey>(
  obj: any,
): obj is EventListenerDiscriptor<K> {
  return obj && isString(obj.event) && isCallable(obj.callback)
}

export type EventListenerPair<K extends EventKey = EventKey> = [
  event: K,
  eventDiscriptor: EventListenerInput<K>,
]

export type EventListenerDiscriptorPair<K extends EventKey = EventKey> = [
  event: K,
  eventDiscriptor: ListenerDiscriptor<K>,
]

// on 入口允许 descriptor、pair 和 map 三种声明形状，进入 DOM 前统一压平成 descriptor。
type ListenerDiscriptorsRecord<K extends EventKey = EventKey> = {
  [EventKey in K]?: EventListenerInput<EventKey>
}

export type EventListenerDeclaration<K extends EventKey = EventKey> =
  | EventListenerDiscriptor<K>
  | EventListenerPair<K>
  | ListenerDiscriptorsRecord<K>
  | undefined

export type EventListeners = MayArray<EventListenerDeclaration>

function isListenerDiscriptorPair(value: any): value is EventListenerPair {
  return value && isArray(value) && value.length === 2 && isString(value[0])
}

/**
 * 展平事件声明，去掉空项。
 * @param eventListeners - 单个声明或声明列表
 * @returns 可逐项注册的监听列表
 * @example
 * toEventListenersList([]) // []
 */
export function toEventListenersList(
  eventListeners: EventListeners,
): NonNullable<EventListenerDeclaration>[] {
  if (!eventListeners) return []
  // 单体输入的情况；要做单独判断
  if (
    isListenerDiscriptorPair(eventListeners) ||
    isEventListenerDiscriptor(eventListeners)
  ) {
    return [eventListeners]
  } else {
    return toArray(eventListeners).filter(notUndefined)
  }
}

/**
 * 把单独的回调补成监听配置。
 * @param discriptorOrCallback - 已有配置或裸回调
 * @returns 统一的回调配置
 */
function toBaseListenerDiscriptor<K extends EventKey>(
  discriptorOrCallback: ListenerDiscriptor<K> | EventCallback<K>,
): ListenerDiscriptor<K> {
  if (isCallable(discriptorOrCallback)) {
    return { callback: discriptorOrCallback }
  } else {
    return discriptorOrCallback
  }
}

/**
 * 把事件声明拆成列表，暂不绑定到元素。
 * @param eventListeners - 一条或多条监听声明
 * @returns 事件名与各监听配置的配对列表
 */
export function toListenerDiscriptorPairs(eventListeners: EventListeners): EventListenerDiscriptorPair[] {
  return toEventListenersList(eventListeners).flatMap(toSingleListenerDiscriptorPairs)
}

/**
 * Dode 已按声明身份拆分列表；单条声明直接展开为监听参数，避免再次包装和遍历列表。
 * @param eventListener - 单条事件声明
 * @returns 事件名与各监听配置的配对列表
 * @example
 * toSingleListenerDiscriptorPairs(eventListener) // 将一条声明拆成可逐项注册的监听
 */
export function toSingleListenerDiscriptorPairs(
  eventListener: NonNullable<EventListenerDeclaration>,
): EventListenerDiscriptorPair[] {
  if (Array.isArray(eventListener)) {
    const [event, discriptorsOrCallbacks] = eventListener
    return toArray(discriptorsOrCallbacks).filter(notUndefined).map(v => [event, toBaseListenerDiscriptor(v)])
  } else if (isEventListenerDiscriptor(eventListener)) {
    return [[eventListener.event, eventListener]]
  } else {
    const purePairs: EventListenerDiscriptorPair[] = []
    for (const [event, discriptorsOrCallbacks] of Object.entries(eventListener) as EventListenerPair[]) {
      for (const discriptorOrCallback of toArray(discriptorsOrCallbacks)) {
        if (!discriptorOrCallback) continue
        purePairs.push([event, toBaseListenerDiscriptor(discriptorOrCallback)])
      }
    }
    return purePairs
  }
}

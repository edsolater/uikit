/**
 * StateView 领域。
 *
 * 本文件定义可读取、可映射的状态视图，以及 StateView 对外暴露的统一转换能力。
 */
import { isFunction } from '@edsolater/fnkit'
import { createMemo, runWithOwner, untrack } from 'solid-js'
import { isPromiseLike, toStateViewFromPromiseLike } from './promise-like'
import type { Source } from './source'
import { mapStateView } from './state'
import type { val, Val } from './read'
import type { derive } from '../../capabilities/stateUtils'

export const stateViewBrand = Symbol('StateView')

export interface StateView<T = any> {
  /**
   * 读取状态视图的当前值。
   * @deprecated 状态系统内部接口。业务代码请使用 {@link val} 读取当前值。
   */
  _read(): T

  /** 确定对象是 StateView，供 isStateView() 使用。 */
  [stateViewBrand]: true

  /**
   * 创建一个新的派生 StateView。
   * @deprecated 状态系统内部接口。业务代码请使用 {@link derive} 派生状态。
   */
  _map<U>(toNew: (value: T) => U): StateView<Val<U>>
}

/**
 * 可转换来源与默认 StateView 的身份映射。
 *
 * WeakMap 只按 Promise 身份复用只读视图，不把视图绑定在首次消费的作用域。
 * 来源不再可达后，映射及其 StateView 可以一同被垃圾回收。
 */
const stateViewCache = new WeakMap<PromiseLike<unknown>, StateView<unknown>>()

export type StateViewOptions<V, U> = {
  /** 转换完成后继续映射 StateView 的当前值。 */
  map: (value: V) => U
}

/**
 * 判断未知值是否为 StateView。
 */
export function isStateView(value: unknown): value is StateView {
  return (value as StateView | null | undefined)?.[stateViewBrand] === true
}

/**
 * 将可转换的数据格式统一转换成 StateView。
 *
 * 普通值直接读取；函数来源由原生计算跟踪依赖与处理异步，已有 StateView 保留身份。
 *
 * PromiseLike 转换为 `StateView<Awaited<V>>`，等待和失败由 Solid 传播。
 *
 * 第二个参数统一表示转换 options；直接传入函数是 `{ map: fn }` 的简写。
 */
export function stateView<V>(sourceOrValue: StateView<V>): StateView<V>
export function stateView<V, U>(
  sourceOrValue: StateView<V>,
  optionsOrMap: StateViewOptions<V, U> | ((value: V) => U),
): StateView<Val<U>>
export function stateView<R, U>(
  sourceOrValue: PromiseLike<R>,
  options: StateViewOptions<Awaited<R>, U>,
): StateView<Val<U>>
export function stateView<R>(
  sourceOrValue: PromiseLike<R>,
): StateView<Awaited<R>>
export function stateView<R, U>(
  sourceOrValue: PromiseLike<R>,
  map: (value: Awaited<R>) => U,
): StateView<Val<U>>
export function stateView<V>(
  sourceOrValue: Source<V> | (() => V),
): StateView<Awaited<V>>
export function stateView<V, U>(
  sourceOrValue: Source<V> | (() => V),
  options: StateViewOptions<Awaited<V>, U>,
): StateView<Val<U>>
export function stateView<V, U>(
  sourceOrValue: Source<V> | (() => V),
  map: (value: Awaited<V>) => U,
): StateView<Val<U>>
export function stateView(
  sourceOrValue: any,
  optionsOrMap?: any,
): StateView<any> {
  const options = isFunction(optionsOrMap)
    ? { map: optionsOrMap }
    : optionsOrMap

  let view: StateView
  // 来源身份只在转换时判定；元数据探测不订阅 Props 等读取视图的声明形状。
  if (untrack(() => isPromiseLike(sourceOrValue))) {
    const cachedStateView = stateViewCache.get(sourceOrValue)
    if (cachedStateView) {
      view = cachedStateView
    } else {
      // 固定来源属于 Promise 身份，首消费者卸载不应销毁其他消费者共享的结果。
      view = runWithOwner(null, () => toStateViewFromPromiseLike(sourceOrValue))
      stateViewCache.set(sourceOrValue, view)
    }
  } else if (untrack(() => isStateView(sourceOrValue))) {
    view = sourceOrValue
  } else {
    const read = isFunction(sourceOrValue)
      ? createMemo(() => {
          const value = sourceOrValue()
          return isPromiseLike(value) ? Promise.resolve(value) : value
        })
      : () => sourceOrValue
    view = {
      _read: read,
      [stateViewBrand]: true,
      _map(toNew) {
        return mapStateView(view, toNew)
      },
    }
  }
  return options?.map ? view._map(options.map) : view
}

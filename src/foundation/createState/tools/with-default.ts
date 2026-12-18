/**
 * 只给 null 和 undefined 补默认值。
 *
 * 普通值直接选取，State 持续跟随被选中的分支，Promise 完成后选取。
 */
import { isFunction } from '@edsolater/fnkit'
import { isState, type StateCore } from '../core'
import { isPromiseLike } from '../promise-like'
import type { State } from './state'
import type { Val } from './val'
import { state } from './state'

/** 仅在空值分支调用默认工厂一次；工厂返回的函数仍是数据。 */
type Selected<V, D> = V extends null | undefined
  ? D extends StateCore ? D : D extends () => infer R ? R : D
  : V

/** 默认值函数不接收参数。要用函数本身作默认值，写 () => fn。 */
type DefaultArgument<D> = D extends StateCore ? D
  : D extends (...args: never[]) => unknown ? D extends () => unknown ? D : never
  : D

/** 给空值补默认值。普通值直接返回，State 跟随更新，Promise 完成后再判断。 */
type Defaulted<S, D> = S extends StateCore ? State<Val<Selected<Val<S>, D>>>
  : S extends Promise<unknown> ? Promise<Awaited<Selected<Val<S>, D>>>
  : S extends PromiseLike<unknown> ? PromiseLike<Val<Selected<Val<S>, D>>>
  : Selected<S, D>

/**
 * 给 null 和 undefined 补默认值。
 * @param value - 当前值
 * @param fallback - 提供默认值，缺值时才调用工厂，State 原样保留
 * @returns 有值时返回原值，否则返回默认值
 */
function selectDefault(value: unknown, fallback: unknown): unknown {
  return value ?? (!isState(fallback) && isFunction(fallback) ? fallback() : fallback)
}

/**
 * 给 null 和 undefined 补默认值，输入是 State 时持续跟踪当前选中的来源。
 * @param input - 原始来源
 * @param defaultValue - 提供默认值，缺值时才读取
 * @returns 补值后的结果，保留来源的异步或响应能力
 */
export function withDefault<S, const D>(input: S, defaultValue: D & DefaultArgument<NoInfer<D>>): Defaulted<S, D>
// 按来源类型补默认值
export function withDefault(input: unknown, defaultValue: unknown): unknown {
  if (isState(input)) return state(input, { defaultValue })
  if (isPromiseLike(input)) return Promise.resolve(input).then(value => selectDefault(value, defaultValue))
  return selectDefault(input, defaultValue)
}

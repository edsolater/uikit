/**
 * 仅在来源完成为空时选用默认值。
 *
 * 普通值直接选取，State 持续跟随被选中的分支，Promise 完成后选取。
 */
import { isFunction } from '@edsolater/fnkit'
import { isState, type StateCore } from '../core'
import { isPromiseLike } from '../promise-like'
import type { State } from '../state-proxy'
import type { Val } from './val'
import { state } from './state'

/** 仅在空值分支调用默认工厂一次；工厂返回的函数仍是数据。 */
type Selected<V, D> = V extends null | undefined
  ? D extends StateCore ? D : D extends () => infer R ? R : D
  : V

/** 默认工厂不接收参数。交付函数数据时，由工厂返回它。 */
type DefaultArgument<D> = D extends StateCore ? D
  : D extends (...args: never[]) => unknown ? D extends () => unknown ? D : never
  : D

/** 为来源补全空值，保留普通结果、依赖跟随或异步交付。 */
type Defaulted<S, D> = S extends StateCore ? State<Val<Selected<Val<S>, D>>>
  : S extends Promise<unknown> ? Promise<Awaited<Selected<Val<S>, D>>>
  : S extends PromiseLike<unknown> ? PromiseLike<Val<Selected<Val<S>, D>>>
  : Selected<S, D>

/** 完成值为空时才选用默认值或调用默认工厂。 */
function selectDefault(value: unknown, fallback: unknown): unknown {
  return value ?? (!isState(fallback) && isFunction(fallback) ? fallback() : fallback)
}

/** 已知节点跟随有效来源，默认工厂只在缺值分支被消费并追踪。 */
export function withDefault<S, const D>(input: S, defaultValue: D & DefaultArgument<NoInfer<D>>): Defaulted<S, D>
export function withDefault(input: unknown, defaultValue: unknown): unknown {
  if (isState(input)) return state(input, { defaultValue })
  if (isPromiseLike(input)) return Promise.resolve(input).then(value => selectDefault(value, defaultValue))
  return selectDefault(input, defaultValue)
}

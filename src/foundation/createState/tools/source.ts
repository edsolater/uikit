/**
 * 按来源的完成值派生新的值表达。
 *
 * 静态值直接映射，State 持续跟随，Promise 等待完成后映射。
 */
import { isState, type StateCore } from '../core'
import { isPromiseLike } from '../promise-like'
import type { Val } from './val'
import type { State } from '../state-proxy'
import { createState } from './createState'

/** 映射结果保留输入来源的同步、异步或动态语义。 */
type SourceResult<S, R> = S extends StateCore ? State<Val<R>>
  : S extends Promise<unknown> ? Promise<Awaited<R>>
  : S extends PromiseLike<unknown> ? PromiseLike<Val<R>>
  : R

/** 已知的 State 持续映射，返回值保留属性节点。 */
export function source<T, R>(input: StateCore<T>, mapper: (value: Val<T>) => R): State<Val<R>>
/** 映射一个来源。函数作为输入时是数据，只有 mapper 会被调用。 */
export function source<S, R>(input: S, mapper: (value: Val<S>) => R): SourceResult<S, R>
export function source(input: unknown, mapper: (value: unknown) => unknown): unknown {
  if (isState(input)) return createState(input, mapper)
  if (isPromiseLike(input)) return Promise.resolve(input).then(mapper)
  return mapper(input)
}

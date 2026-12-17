/**
 * 更新一个来源并返回更新后的来源。
 *
 * State 继续使用原节点；静态值或 Promise 由调用者接回替换结果。
 */
import { isFunction } from '@edsolater/fnkit'
import { isState, type StateCore } from '../core'
import { isPromiseLike } from '../promise-like'
import type { Val } from './val'
import type { Source } from '../source'

/** State 保留身份；只有依赖旧异步值的更新才需要等待。 */
type Updated<S, R, AsyncResult = R> = S extends StateCore ? S
  : S extends Promise<unknown> ? AsyncResult
  : S extends PromiseLike<unknown> ? S | AsyncResult
  : R

/** 根据原完成值更新。要交付函数数据时，用 updater 返回该函数。 */
export function set<S, R extends Source<Val<NoInfer<S>>>>(
  source: S, updater: (previous: Val<S>) => R,
): Updated<S, R, Promise<Awaited<R>>>
/** 直接替换普通来源，或向原 State 写入；无需先读取旧值。 */
export function set<S, R extends Source<Val<NoInfer<S>>>>(
  source: S, next: R extends StateCore ? R : R extends (...args: never[]) => unknown ? never : R,
): Updated<S, R>
export function set(source: unknown, next: unknown): unknown {
  if (isState(source)) {
    source.set(next)
    return source
  }
  if (isState(next) || !isFunction(next)) return next
  return isPromiseLike(source) ? Promise.resolve(source).then(next) : next(source)
}

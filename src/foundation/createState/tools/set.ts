/**
 * 直接写入新值，或用旧值算出新值。
 *
 * 传 State 会改原节点。传普通值或 Promise，记得接住返回值。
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

/**
 * 更新来源。要把函数当值存入，用更新函数返回它。
 * @param source - 要更新的来源
 * @param updater - 用旧值计算新值
 * @param next - 直接写入的新值
 * @returns 写入 State 时返回原节点，否则返回更新结果
 */
export function set<S, R extends Source<Val<NoInfer<S>>>>(
  source: S, updater: (previous: Val<S>) => R,
): Updated<S, R, Promise<Awaited<R>>>
/** 直接替换普通来源，或向原 State 写入；无需先读取旧值。 */
export function set<S, R extends Source<Val<NoInfer<S>>>>(
  source: S, next: R extends StateCore ? R : R extends (...args: never[]) => unknown ? never : R,
): Updated<S, R>
// 直接写入新值，或等旧值就绪后计算
export function set(source: unknown, next: unknown): unknown {
  if (isState(source)) {
    source.set(next)
    return source
  }
  if (isState(next) || !isFunction(next)) return next
  return isPromiseLike(source) ? Promise.resolve(source).then(next) : next(source)
}

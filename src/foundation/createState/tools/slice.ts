/**
 * 当前来源的异步切片。
 *
 * State 在调用时选定这一次工作，后续写入不会改变已交出的切片。
 */
import { isState } from '../core'
import type { Val } from './val'

/** 用 Promise 交付当次结果。State 的切片保留首次 then 或 await 才消费的语义。 */
export function slice<S>(source: S): Promise<Val<S>>
export function slice(source: unknown): Promise<unknown> {
  return isState(source) ? source._slice() : Promise.resolve(source)
}

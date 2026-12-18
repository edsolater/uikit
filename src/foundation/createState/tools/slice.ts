/**
 * 当前来源的异步切片。
 *
 * State 在调用时选定这一次工作，后续写入不会改变已交出的切片。
 */
import { isState } from '../core'
import type { Val } from './val'

/**
 * 返回本次结果的 Promise。State 切片到第一次 then 或 await 时才读取。
 * @param source - 本次要读取的来源
 * @returns 本批更新完成后的值
 */
export function slice<S>(source: S): Promise<Val<S>>
export function slice(source: unknown): Promise<unknown> {
  return isState(source) ? source._slice() : Promise.resolve(source)
}

/** 让普通函数接收 Source。读取时才计算，来源变了就跟着更新。 */
import { val, type Val } from './val'
import type { StateCore } from '../core'
import type { Source } from '../source'
import type { State } from './state'
import { state } from './state'

/** 按原参数位置接受来源，保留可选参数和剩余参数。 */
type SourceParameters<Args extends unknown[]> = {
  [Index in keyof Args]: Source<Args[Index]>
}

/** 对象结果可整体读取，State 代理提供的字段也可单独作为来源传递。 */
type SrcResult<Value> = [Value] extends [object]
  ? PromiseLike<Value> & {
      [Key in Exclude<keyof State<Value>, keyof StateCore>]: Source<Val<State<Value>[Key]>>
    }
  : Source<Value>

/**
 * 让普通函数也能接收 Source。读取结果时才取各参数的值，函数参数仍当作数据传入。
 * 对象和数组结果可以直接取字段，字段也会跟随来源更新。
 * 给包装后的函数加 src 前缀，方便和原函数区分。
 * @param compute - 用各参数的当前值计算结果，原函数保持不变
 * @returns 包装后的函数，每次调用都返回独立的 Source
 * @example
 * const srcDouble = src((price: number) => price * 2)
 * const price = createState(5)
 * val(srcDouble(price)) // 10
 * @see [src 命名与组合用法](../SPEC.md#src)
 */
export function src<Args extends unknown[], Result>(
  compute: (...args: Args) => Result,
): (...sources: SourceParameters<Args>) => SrcResult<Val<Result>>
// 读取来源参数后调用原函数
export function src<Args extends unknown[], Result>(compute: (...args: Args) => Result) {
  return (...sources: SourceParameters<Args>): Source<Val<Result>> =>
    state(() => compute(...sources.map(source => val(source)) as Args))
}

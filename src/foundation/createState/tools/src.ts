/** 普通计算函数的 Source 参数接入，复用 State 的惰性计算与来源跟随。 */
import { val, type Val } from '../read'
import type { StateCore } from '../core'
import type { Source } from '../source'
import type { State } from '../state-proxy'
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
 * 包装普通函数的参数入口，使包装后的函数接受 Source，每次调用返回独立的计算 Source。
 * 参数在结果被消费时解包，普通函数参数保持数据身份；原函数不被修改。
 * 对象和数组结果可直接取得字段 Source，字段的完成值仍在消费时计算或等待。
 *
 * 预包装函数统一加 src 前缀，表示 Source 输入与输出；普通值也可直接传入。
 * 普通版本有独立用途时保留动作名，否则直接内联计算。
 * 详细用法、繁琐写法的简化对照与适用边界见 [src 用法与简化示例](../SPEC.md#src)。
 *
 * @example
 * import { createState, src, val } from '@/foundation'
 *
 * const srcCalculateTotal = src((price: number, quantity: number) => price * quantity)
 * const price = createState(10)
 * const total = srcCalculateTotal(price, 2) // State 与普通值混合传入，返回 Source。
 * val(total) // 20
 * price.set(15)
 * val(total) // 30，读取时跟随来源更新。
 * const srcDescribePrice = src((value: number) => ({ text: `${value} 元` }))
 * const text = srcDescribePrice(price).text // Source<string>，直接交给下游。
 */
export function src<Args extends unknown[], Result>(
  compute: (...args: Args) => Result,
): (...sources: SourceParameters<Args>) => SrcResult<Val<Result>>
export function src<Args extends unknown[], Result>(compute: (...args: Args) => Result) {
  return (...sources: SourceParameters<Args>): Source<Val<Result>> =>
    state(() => compute(...sources.map(source => val(source)) as Args))
}

/** 普通计算函数的 Source 参数接入，复用 State 的惰性计算与来源跟随。 */
import { val, type Val } from '../read'
import type { Source } from '../source'
import { state } from './state'

/** 按原参数位置接受来源，保留可选参数和剩余参数。 */
type SourceParameters<Args extends unknown[]> = {
  [Index in keyof Args]: Source<Args[Index]>
}

/**
 * 包装普通函数的参数入口，使包装后的函数接受 Source，每次调用返回独立的计算 Source。
 * 参数在结果被消费时解包，普通函数参数保持数据身份；原函数不被修改。
 *
 * 预包装函数沿用自然业务名，对应同步实现用 raw 前缀区分；调用处直接传 Source，保持简洁易读。
 * 详细用法、繁琐写法的简化对照与适用边界见 [makeSourceable 用法与简化示例](../SPEC.md#makesourceable)。
 *
 * @example
 * import { createState, makeSourceable, val } from '@/foundation'
 *
 * function rawCalculateTotal(price: number, quantity: number) { return price * quantity }
 * const calculateTotal = makeSourceable(rawCalculateTotal)
 * const price = createState(10)
 * const total = calculateTotal(price, 2) // State 与普通值混合传入，返回 Source。
 * val(total) // 20
 * price.set(15)
 * val(total) // 30，读取时跟随来源更新。
 */
export function makeSourceable<Args extends unknown[], Result>(compute: (...args: Args) => Result) {
  return (...sources: SourceParameters<Args>): Source<Val<Result>> =>
    state(() => compute(...sources.map(source => val(source)) as Args))
}

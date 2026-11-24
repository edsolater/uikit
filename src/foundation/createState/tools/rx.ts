/** 普通计算函数的 Source 参数接入，复用 State 的惰性计算与来源跟随。 */
import { val, type Val } from '../read'
import type { Source } from '../source'
import type { State } from '../state-proxy'
import { state } from './state'

/** 按原参数位置接受来源，保留可选参数和剩余参数。 */
type SourceParameters<Args extends unknown[]> = {
  [Index in keyof Args]: Source<Args[Index]>
}

/**
 * 让普通函数接受 Source 参数，每次调用返回独立的计算 State。
 * 参数在结果被消费时解包，普通函数参数保持数据身份；原函数不被修改。
 *
 * @example
 * const rxAdd = rx((left: number, right: number) => left + right)
 * const total = rxAdd(price, 2)
 * val(total) // 读取计算结果，后续跟随 price 更新。
 */
export function rx<Args extends unknown[], Result>(compute: (...args: Args) => Result) {
  return (...sources: SourceParameters<Args>): State<Val<Result>> =>
    state(() => compute(...sources.map(source => val(source)) as Args))
}

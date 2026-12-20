/** 判断来源的完成值，接受普通 checker 或按 Object.is 比较的期望值。 */
import { is, isFunction } from '@edsolater/fnkit'
import { isState } from '../core'
import type { Source } from '../source'
import { src } from './src'

/** 普通函数只走 checker 入口，不能作为值重载绕过 checker 的参数约束。 */
type ExpectedValue<Value> = Value extends Function ? never : Value

/**
 * 判断来源当前是否符合条件。传函数时调用它，传其他值时用 Object.is 比较，不解包期望值。
 * 要比较函数本身，传 FNKit 的 is(handler)。类型守卫不会收窄来源类型。
 * @param source - 提供待判断的值
 * @param checker - 判断当前值的函数
 * @param expected - 直接比较的目标值
 * @returns 随来源变化的判断结果，用 val 读取布尔值
 * @example
 * const status = createState('待付款')
 * val(check(status, '待付款')) // true
 * @see [更多用法](../SPEC.md#check)
 */
export function check<Value>(source: Source<Value>, checker: (value: Value) => Source<boolean>): Source<boolean>
export function check<Value, Expected>(source: Source<Value>, expected: ExpectedValue<Expected>): Source<boolean>
// 读取结果时判断来源是否符合条件
export function check(source: Source<unknown>, checkerOrExpected: unknown): Source<boolean> {
  const checker: (value: unknown) => Source<boolean> = !isState(checkerOrExpected) && isFunction(checkerOrExpected)
    ? checkerOrExpected
    : is(checkerOrExpected)
  return src(checker)(source)
}

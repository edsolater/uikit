/** 判断来源的完成值，接受普通 checker 或按 Object.is 比较的期望值。 */
import { is, isFunction } from '@edsolater/fnkit'
import type { Source } from '../source'
import { makeSourceable } from './make-sourceable'

/** 普通函数只走 checker 入口，不能作为值重载绕过 checker 的参数约束。 */
type ExpectedValue<Value> = Value extends Function ? never : Value

/**
 * 判断来源的完成值，返回持续更新的布尔 Source；普通函数作为 checker 执行。
 * checker 通常返回 boolean，也可返回布尔来源；期望值按 Object.is 比较且不解包。
 * 类型守卫不会收窄来源的完成值类型，比较函数引用时传 FNKit is(handler) checker。
 * 基础用法见下例，完整对照与组合见 [check 判断来源](../SPEC.md#check)。
 *
 * @example
 * import { isString } from '@edsolater/fnkit'
 * import { createState, check, val } from '@/foundation'
 *
 * const value = createState<unknown>('正文')
 * const isText = check(value, isString)
 * const isMissing = check(value, undefined) // 也可以传 is(undefined) checker。
 * val(isText) // true
 * value.set(undefined)
 * val(isText) // false，读取时跟随来源更新。
 * val(isMissing) // true，比较的是来源完成值与 undefined。
 */
export function check<Value>(source: Source<Value>, checker: (value: Value) => Source<boolean>): Source<boolean>
export function check<Value, Expected>(source: Source<Value>, expected: ExpectedValue<Expected>): Source<boolean>
export function check(source: Source<unknown>, checkerOrExpected: unknown): Source<boolean> {
  const checker: (value: unknown) => Source<boolean> = isFunction(checkerOrExpected)
    ? checkerOrExpected
    : is(checkerOrExpected)
  return makeSourceable(checker)(source)
}

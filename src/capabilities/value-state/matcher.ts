/**
 * 比较来源的当前值。
 *
 * is 立即比较，match 等到读取结果时才比较。
 */
import { check, source, val, type Source } from '@/foundation'
import { is as isExpectedValue, isFunction } from '@edsolater/fnkit'

/**
 * 判断当前值是否匹配。
 * @param value - 来源的当前值
 * @returns 匹配结果，可随依赖变化
 */
type MatcherPredicate<Value> = (value: Value) => Source<boolean>

export interface MatcherOperator<Value> {
  /**
   * 跟踪当前值是否匹配。只想比较一次时用 is。
   * @param targetValueOrPredicate - 传普通值时用 Object.is 比较，传函数时用当前值调用它
   * @returns 用 val 读取的匹配结果，随来源变化
   */
  match: (
    targetValueOrPredicate: Value | MatcherPredicate<Value>,
  ) => Source<boolean>

  /**
   * 跟踪不匹配的情况。
   *
   * 等价于响应式版本的 !val(match(targetValueOrPredicate))。
   * @param targetValueOrPredicate - 目标值或判断函数
   * @returns 不匹配时为真的来源
   */
  notMatch: (
    targetValueOrPredicate: Value | MatcherPredicate<Value>,
  ) => Source<boolean>

  /**
   * 比较来源的当前值。
   *
   * 用于命令式逻辑、事件处理、一次性判断。
   *
   * 注意：
   * - 返回 boolean
   * - 不创建派生 State
   * - 响应式等值判断请用 match()
   * @param targetValue - 目标值
   * @returns 相等时为真
   */
  is: (targetValue: Value) => boolean

  /**
   * 比较来源的当前值。
   *
   * 等价于 !is(targetValue)。
   * @param targetValue - 目标值
   * @returns 不相等时为真
   */
  isNot: (targetValue: Value) => boolean
}

/**
 * 判断当前值是否匹配。is 立即比较，match 跟随来源更新。
 *
 * 该能力只包装读取，不接管状态写入。
 * @param input - 要比较的值或动态来源
 * @returns 判断相等、匹配或不匹配的方法
 * @example
 * val(createMatcher(3).match(3)) // true
 */
export function createMatcher<Value>(
  input: Source<Value>,
): MatcherOperator<Value> {
  /**
   * 判断是否传入了判断函数。
   * @param targetValueOrPredicate - 期望值或判断函数
   * @returns 传入函数时为 true
   */
  const isPredicate = (
    targetValueOrPredicate: Value | MatcherPredicate<Value>,
  ): targetValueOrPredicate is MatcherPredicate<Value> => {
    return isFunction(targetValueOrPredicate)
  }

  const is = (targetValue: Source<Value>) => {
    return Object.is(val(input), val(targetValue))
  }

  const isNot = (targetValue: Source<Value>) => {
    return !is(targetValue)
  }

  /**
   * 用判断函数或期望值检查当前输入。
   * @param targetValueOrPredicate - 匹配条件或期望值
   * @returns 随输入更新的匹配结果
   */
  const match = (targetValueOrPredicate: Value | MatcherPredicate<Value>) => {
    if (isPredicate(targetValueOrPredicate)) {
      return check(input, targetValueOrPredicate)
    }
    return check(input, isExpectedValue(targetValueOrPredicate))
  }

  /**
   * 取匹配结果的反值。
   * @param targetValueOrPredicate - 匹配条件或期望值
   * @returns 不匹配时为真的动态结果
   */
  const notMatch = (
    targetValueOrPredicate: Value | MatcherPredicate<Value>,
  ) => {
    return source(match(targetValueOrPredicate), matched => !matched)
  }

  return {
    match,
    notMatch,
    is,
    isNot,
  }
}

/**
 * 来源变化时，重新判断是否满足条件。
 * @param source - 要检查的值或来源
 * @param matchFunction - 判断当前值是否符合条件
 * @returns 随来源更新的判断结果
 */
export function createMatch<Value>(
  source: Source<Value>,
  matchFunction: (value: Value) => boolean,
): Source<boolean> {
  return check(source, matchFunction)
}

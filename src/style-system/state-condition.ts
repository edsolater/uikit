/** 独立主体状态条件；局部创建不登记快捷名。 */
import { hasProperty, isObject, isString } from '@edsolater/fnkit'
import { condition, type Condition } from './condition'

/** 字符串只表达已登记快捷名；原始 CSS 使用 StateCondition 对象。 */
export type StateConditionInput = string | StateCondition

/** 状态与地址都描述一个 CSS 条件，使用位置决定其职责。 */
export type StateCondition = Condition

/**
 * 把状态条件统一成条件对象。
 * @param input - CSS 条件文本或已有条件
 * @returns 文本转成新条件，已有对象原样返回
 */
export function stateCondition(input: string | Condition): StateCondition {
  return isString(input) ? condition(input) : input
}

/**
 * 检查对象能否作为状态条件。
 * @param input - 待检查的值
 * @returns 对象的 header 是字符串时为 true
 */
export const isStateCondition = (input: unknown): input is StateCondition =>
  isObject(input) && hasProperty(input, 'header', isString)

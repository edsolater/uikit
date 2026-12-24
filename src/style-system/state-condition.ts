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

/**
 * 判断状态能否用选择器排除。
 * @param state - 已解析的状态条件
 * @returns 选择器状态为 true，媒体查询等规则条件为 false
 */
export function isOmittableState(state: StateCondition): boolean {
  return !state.header.trimStart().startsWith('@')
}

/**
 * 构造排除给定状态的零权重选择器后缀。
 * @param selectors - 已校验的状态选择器
 * @returns 可附在主体后的选择器片段，无状态时为空字符串
 */
export function stateOmissionSuffix(selectors: readonly string[]): string {
  return selectors.length ? `:where(:not(${[...selectors].sort().join(', ')}))` : ''
}

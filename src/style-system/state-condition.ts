/** 独立主体状态条件；局部创建不登记快捷名。 */
import { assert, hasProperty, isFunction, isObject, isString } from '@edsolater/fnkit'
import { condition, type Condition } from './condition'

/** 主体状态保留地址信息，作为计算属性名时使用 CSS 块头。 */
export interface StateCondition extends Condition {
  [Symbol.toPrimitive](): string
}

/** 可直接写快捷名、显式 CSS 或复用状态对象。 */
export type StateConditionInput = string | StateCondition

/** 区分状态条目和嵌套的状态配置对象。 */
export const isStateCondition = (input: unknown): input is StateCondition =>
  isObject(input) &&
  hasProperty(input, 'header', isString) &&
  hasProperty(input, Symbol.toPrimitive, isFunction)

/** 交叉类型仅用于让 TypeScript 接受计算属性名，运行时返回对象。 */
export function stateCondition(input: string | Condition) {
  let state: StateCondition
  if (isStateCondition(input)) {
    state = input
  } else {
    let header = isString(input) ? input.trim() : input.header
    // 伪类列表整体限定在当前主体，避免第二项成为后代选择器。
    if (header.startsWith(':') && !header.includes('&'))
      header = header.includes(',') ? `&:is(${header})` : '&' + header
    assert(
      header.includes('&') || header.startsWith('@'),
      `快捷名未登记：${header}。显式条件请使用带 & 的选择器、伪类或 @ 规则。`,
    )
    state = {
      ...condition(header),
      [Symbol.toPrimitive]() {
        return this.header
      },
    }
  }
  return state as StateCondition & string
}

/**
 * 判断状态能否用选择器排除。
 * @param state - 已解析的状态条件
 * @returns 可放入 :not() 的主体选择器为 true，媒体查询和伪元素为 false
 */
export function isOmittableState(state: StateCondition): boolean {
  // 属性引号中的文本不是伪元素，排除时保留原选择器。
  const selector = state.header.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '')
  return !selector.startsWith('@') && !/::|:(?:before|after|first-line|first-letter)\b/i.test(selector)
}

/**
 * 构造排除给定状态的零权重选择器后缀。
 * @param selectors - 已校验的状态选择器
 * @returns 可附在主体后的选择器片段，无状态时为空字符串
 */
export function stateOmissionSuffix(selectors: readonly string[]): string {
  return selectors.length ? `:where(:not(${[...selectors].sort().join(', ')}))` : ''
}

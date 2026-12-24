/** 普通文档流中组件的块方向外边距。 */
import { assert, isNumber } from '@edsolater/fnkit'
import type { JSSValuable } from '../../content'
import { omit, type DeclarationObject, type Rules } from '../../rule'
import { isOmittableState, stateCondition, stateOmissionSuffix } from '../../state-condition'
import { resolveStateCondition } from '../../state-condition-registry'
import { inFlowItem } from '../conditions/layout'
import { multiply } from '../functions/calc'
import { baseMargin } from '../tokens/space'

/**
 * 数字按基础外边距的倍率计算，其他样式值直接用于块方向。
 * @param value - 默认值或状态值
 * @returns 对应的外边距表达式
 */
function marginValue(value: JSSValuable): JSSValuable {
  if (!isNumber(value)) return value
  return value === 1 ? baseMargin : multiply(baseMargin, value)
}

/**
 * 为流内组件设置块方向外边距。命中 omit 时将整条声明交给外部布局。
 * @param value - 基础外边距的倍率或具体样式值，默认取一倍
 * @param options - state 的键使用状态快捷名或以 & 开头的选择器
 * @returns 默认值和各状态共用流内条件的 margin-block 声明
 * @example
 * rules('.Button', [margin(0.5, { state: { plain: omit } })])
 */
export function margin(
  value: JSSValuable = 1,
  options?: { state?: Record<string, JSSValuable> },
): DeclarationObject {
  /** 同一条件下按声明顺序应用基础值和状态值。 */
  const declarations: Rules = [[undefined, undefined, marginValue(value)]]
  /** 省略状态同时排除基础值和所有状态覆盖。 */
  const excluded: string[] = []
  for (const [key, next] of Object.entries(options?.state ?? {})) {
    const condition = key.startsWith('&') ? stateCondition(key) : resolveStateCondition(key)
    if (next === omit) {
      assert(isOmittableState(condition), 'margin 的 omit 状态必须使用同一主体的选择器。')
      excluded.push(condition.header)
    } else {
      declarations.push([[condition], undefined, marginValue(next)])
    }
  }
  const selector = `&${inFlowItem}${stateOmissionSuffix(excluded)}`
  return { 'margin-block': [[[selector], undefined, declarations]] }
}

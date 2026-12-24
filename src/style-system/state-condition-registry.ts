/** 状态快捷名静态对应现成条件，查找不改变 CSS 或声明顺序。 */
import { isString } from '@edsolater/fnkit'
import { stateCondition } from './state-condition'
import type { StateCondition, StateConditionInput } from './state-condition'
import { interactionStateConditions } from './pieces/conditions/interaction'
import { profileStateConditions } from './pieces/conditions/profile'
import { environmentStateConditions } from './pieces/conditions/environment'

/** 预置状态快捷名与条件对象的静态对应表。 */
export const stateConditionRegistry: Record<string, ReturnType<typeof stateCondition>> =
  Object.assign(Object.create(null), {
    ...interactionStateConditions,
    ...profileStateConditions,
    ...environmentStateConditions,
  })

/**
 * 优先解析快捷名，其余输入按显式 CSS 条件处理。
 * @param input - 状态名、CSS 文本或状态对象
 * @returns 对应的条件对象，状态名未登记时抛错
 */
export function resolveStateCondition(
  input: StateConditionInput,
): StateCondition {
  if (!isString(input)) return input
  return stateConditionRegistry[input] ?? stateCondition(input)
}

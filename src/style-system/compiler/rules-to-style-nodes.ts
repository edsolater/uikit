/** 将有序 Rules 展开为带条件地址的 JSS 样式节点队列。 */
import {
  assert,
  isFunction,
  isArray,
  isNumber,
  isString,
} from '@edsolater/fnkit'
import {
  resolveConditionPath,
  type TargetConditionPath,
} from '../condition'
import { resolveJSSKey, type JSSKey } from '../key'
import type { Rules } from '../rule'
import { isJSSContent, isJSSProducer, type JSSValuable } from '../content'
import { joinTokens, sequenceParts } from '../pieces/token-factory/list'
import { isToken } from '../token/core'
import { cssOperation } from '../token/css'
import { localOmissions } from '../token/compilation'
import type { JSSStyleNode } from './contracts'

/**
 * 将源 Rules 展开为有序节点；嵌套项继承外层地址与 Key，递归或无效内容时报错。
 * @param sourceRules - 包含嵌套声明的规则
 * @returns 按原顺序展开的样式节点
 * @example
 * rulesToStyleNodes(sourceRules) // 每条展开的声明都有对应地址
 */
export function rulesToStyleNodes(sourceRules: Rules): JSSStyleNode[] {
  const styleNodes: JSSStyleNode[] = []
  const expandingRuleGroups = new Set<Rules>()

  /**
   * 将 Rules 接到当前节点队列；嵌套项沿用上层地址与 Key。
   * @param rules - 本层声明
   * @param parentPath - 上层条件地址
   * @param inheritedKey - 未单独声明时沿用的键
   * @example
   * appendStyleNodes(rules, parentPath, inheritedKey) // 将嵌套声明接到当前队列
   */
  const appendStyleNodes = (
    rules: Rules,
    parentPath: TargetConditionPath = [],
    inheritedKey?: JSSKey,
    declarationGroup?: object,
  ): void => {
    assert(
      !expandingRuleGroups.has(rules),
      'Rules 内容存在递归引用，无法生成 CSS。',
    )
    expandingRuleGroups.add(rules)
    try {
      for (const [relativePath, ruleKey, ruleContent] of rules) {
        // 省略的声明不建节点，也不参与同一属性的归并。
        if (ruleContent === 'omit') continue
        const targetConditionPath = [
          ...parentPath,
          ...(resolveConditionPath(relativePath) ?? []),
        ]
        assert(
          targetConditionPath.every(item => isString(item.header)),
          'CSS Condition 的 header 必须是字符串。',
        )
        const key = ruleKey ?? inheritedKey
        if (isArray(ruleContent)) {
          assert(
            ruleContent.every(entry => isArray(entry) && entry.length === 3),
            '嵌套 Rules 必须由路径、Key、内容三项组成。',
          )
          appendStyleNodes(ruleContent as Rules, targetConditionPath, key)
          continue
        }
        assert(
          isDeclarationValue(ruleContent),
          'Rules 声明内容不是可编译的 CSS 内容。',
        )
        const conditionPath = { targetConditionPath, stateConditionPath: [] }
        const longhands =
          key === undefined ? undefined : expandKey(key, ruleContent)
        if (longhands) {
          appendStyleNodes(longhands, targetConditionPath, undefined, longhands)
          continue
        }
        styleNodes.push({
          compileRevision: 0,
          declarationGroup,
          conditionPath,
          key,
          content: ruleContent,
        })
      }
    } finally {
      expandingRuleGroups.delete(rules)
    }
  }

  appendStyleNodes(sourceRules)
  return styleNodes
}

/**
 * 判断输入能否直接作为声明值。
 * @param value - 规则中的候选值
 * @returns 可直接处理时为 true
 */
const isDeclarationValue = (value: unknown): value is JSSValuable =>
  value === undefined ||
  isString(value) ||
  isNumber(value) ||
  isJSSContent(value) ||
  isFunction(value)

/**
 * 按 CSS 的顺序把缩写拆成长属性。只有一个值时保留缩写。
 * @param key - 定义展开方式的样式键
 * @param value - 缩写输入
 * @returns 展开后的规则，不能展开时为 undefined
 * @example
 * expandKey(key, value) // 将可展开的缩写拆成长属性
 */
function expandKey(key: JSSKey, value: JSSValuable): Rules | undefined {
  const values = sequenceParts(value)
  if (!values?.every(isDeclarationValue)) return
  const parts = values.filter(part => part !== undefined)
  const target = resolveJSSKey(key)
  if (isString(target) || isToken(target) || !target.shorthand) return
  if (parts.length === 1) return [[undefined, target, parts[0]]]
  const shorthand = target.shorthand
  const { longhands, positions } = shorthand
  const mapping = positions[parts.length - 1]
  if (!mapping) return
  if (parts.includes('omit') || parts.every(part => shorthand.isLiteral(part)))
    return longhands.map((longhand, index) => [undefined, longhand, parts[mapping[index]]])

  // 不透明的多值保留原生简写。只有同址变量让位时才需要独立控制方向。
  if (!parts.some(part => isJSSProducer(part) || (isToken(part) && part.state))) return
  const sequence = cssOperation((context, controller, resolveValue) => {
    const resolved = parts.map(resolveValue)
    const split = resolved.some(part => localOmissions(part, context, controller).length)
    if (context.node.deferredReason) return
    if (!split) {
      controller.setContent(context, resolved.includes('omit')
        ? joinTokens(resolved.filter(part => part !== 'omit'), 'in-sequence')
        : value)
      return
    }
    for (const [index, longhand] of longhands.entries()) {
      controller.insert(
        { before: context.node, conditionPath: context.conditionPath },
        [longhand, resolved[mapping[index]]],
        { owner: context.node, initialize: node => { node.declarationGroup = context.node.declarationGroup } },
      )
    }
    controller.setContent(context, undefined)
  })
  return [[undefined, target, sequence]]
}

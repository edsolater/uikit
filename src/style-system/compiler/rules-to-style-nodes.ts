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
  type ConditionPath,
  type TargetConditionPath,
} from '../condition'
import { resolveJSSKey, type JSSKey } from '../key'
import { omit, type Rules } from '../rule'
import { isJSSContent } from '../content'
import { valueSequenceParts } from '../pieces/token-factory/list'
import { isToken, type TokenInput } from '../token/core'
import type { JSSStyleNode } from './contracts'

/**
 * 将源 Rules 展开为有序节点；嵌套项继承外层地址与 Key，递归或无效内容时报错。
 */
export function rulesToStyleNodes(sourceRules: Rules): JSSStyleNode[] {
  const styleNodes: JSSStyleNode[] = []
  const expandingRuleGroups = new Set<Rules>()

  /**
   * 将 Rules 接到当前节点队列；嵌套项沿用上层地址与 Key。
   */
  const appendStyleNodes = (
    rules: Rules,
    parentPath: TargetConditionPath = [],
    inheritedKey?: JSSKey,
  ): void => {
    assert(
      !expandingRuleGroups.has(rules),
      'Rules 内容存在递归引用，无法生成 CSS。',
    )
    expandingRuleGroups.add(rules)
    try {
      for (const [relativePath, ruleKey, ruleContent] of rules) {
        // 省略的声明不建节点，也不参与同一属性的归并。
        if (ruleContent === omit) continue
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
        const longhands =
          key === undefined ? undefined : expandKey(key, ruleContent)
        if (longhands) {
          appendStyleNodes(longhands, targetConditionPath)
          continue
        }
        styleNodes.push({
          compileRevision: 0,
          conditionPath: { targetConditionPath, stateConditionPath: [] },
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

const isDeclarationValue = (value: unknown): value is TokenInput =>
  value === undefined ||
  isString(value) ||
  isNumber(value) ||
  isJSSContent(value) ||
  isFunction(value)

/** Key 将已知输入位置映射到真实属性，子项继续走同一个声明生成循环。 */
function expandKey(key: JSSKey, value: TokenInput): Rules | undefined {
  const values = valueSequenceParts(value)
  if (!values?.every(isDeclarationValue)) return
  const parts = values.filter(part => part !== undefined)
  const target = resolveJSSKey(key)
  if (isString(target) || isToken(target) || !target.shorthand) return
  if (parts.length === 1) return [[undefined, target, parts[0]]]
  const explicitOmit = parts.some(
    part =>
      part === omit ||
      (isToken(part) && part.state?.values().some(rule => rule === omit)),
  )
  const shorthand = target.shorthand
  const { longhands, positions } = shorthand
  // 无显式省略时，未确定语义的原生值仍交给浏览器解析。
  if (!explicitOmit && !parts.every(part => shorthand.isLiteral(part))) return
  const mapping = positions[parts.length - 1]
  if (mapping)
    return longhands.map((longhand, index) => [
      undefined, longhand, parts[mapping[index]],
    ])
}

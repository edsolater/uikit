/**
 * Token 的 CSS 编译准备。
 *
 * 为实际消费建立定义、状态与注册。
 *
 * 对象生命周期与每个声明位置的 CSS 接线分别处理。
 */
import {
  createJSSContent,
  type JSSCompileContext,
  type JSSValue,
} from '../content'
import {
  appendStateCondition,
  condition,
  conditionAddressKey,
  type ConditionPath,
} from '../condition'
import { propertyName } from '../key'
import { omit } from '../rule'
import { stateOmissionSuffix } from '../state-condition'
import type { ASTController } from '../compiler/contracts'
import type { Token } from './core'
import { cssCustomProperty, cssTokenName } from './css'
import { activateCSSRegistration } from './registration'
import {
  consumeDeclaration,
  cssHomePath,
  declaredCSSProperty,
  ensureDefinition,
} from './declare'

/**
 * 为当前消费位置准备变量。作为键使用时取得属性名称，作为值使用时取得变量引用。
 * @param token - 要声明或引用的变量
 * @param context - 声明位置与消费角色
 * @param controller - 发布定义与状态的编译控制器
 * @returns 变量名、变量引用或省略原属性声明的标记
 * @example
 * // 当前编译位置是 width: gap 的值，gap 是名为 gap 的 Token。
 * const reference = prepareToken(gap, context, controller)
 * if (hasJSSContentOutput(reference)) reference.toCSSString() // 'var(--gap)'
 */
export function prepareToken(
  token: Token,
  context: JSSCompileContext,
  controller: ASTController,
): JSSValue {
  const { node, key, content, conditionPath, role } = context
  const target = cssCustomProperty(token)
  activateCSSRegistration(target, context, controller)

  if (role === 'declaration-key') {
    if (
      node.key === token &&
      !declaredCSSProperty(node) &&
      (node.content as { kind?: string } | undefined)?.kind !== 'css-modification'
    )
      ensureDefinition(node, controller, target)
    return createJSSContent(() => cssTokenName(token))
  }

  consumeDeclaration(context, controller, target)
  const reference = createJSSContent(() => token.toCSSString())
  if (content !== token || key === undefined) return reference

  const outputCondition = getPropertyOutputCondition(token, conditionPath)
  if (!outputCondition || propertyName(key).startsWith('--')) return reference

  // 同址变量重绑定沿用源声明已有的分支。
  if (!controller.has({ productTag: node }))
    controller.insert(
      { after: node, conditionPath: appendStateCondition(conditionPath, outputCondition) },
      [key, reference],
      { owner: node, productTag: node },
    )
  return omit
}

/**
 * 取出属性可生效的条件。Token 有省略状态且当前地址是它的定义位置时，返回排除条件。
 * 其他情况返回 undefined，属性沿用原地址。
 *
 * @example
 * getPropertyOutputCondition(token, path)
 * // .Example 上的 plain: omit 得到 &:where(:not(&[data-appearance="plain"]))。
 * // .Example .Child 读取同一个固定在 .Example 的 Token 时得到 undefined。
 * @param token - 带状态定义的样式值
 * @param path - 本次使用的条件地址
 * @returns 排除省略状态后的条件，其他位置为 undefined
 */
function getPropertyOutputCondition(token: Token, path: ConditionPath) {
  const omittedStateSelectors = [...(token.state ?? [])].flatMap(([state, value]) =>
    value === omit ? [state.header] : [],
  )
  if (!omittedStateSelectors.length) return
  const home = cssHomePath(cssCustomProperty(token), path)
  if (conditionAddressKey(home) !== conditionAddressKey(path)) return
  return condition(`&${stateOmissionSuffix(omittedStateSelectors)}`)
}

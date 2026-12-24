/**
 * Token 的 CSS 编译准备。
 *
 * 为实际消费建立定义、状态与注册。
 *
 * 对象生命周期与每个声明位置的 CSS 接线分别处理。
 */
import {
  isJSSProducer,
  createJSSContent,
  type JSSCompileContext,
  type JSSValue,
} from '../content'
import {
  appendStateCondition,
  conditionAddressKey,
} from '../condition'
import { propertyName } from '../key'
import { stateOmissionSuffix, stateCondition } from '../state-condition'
import type { ASTController } from '../compiler/contracts'
import { isToken, type Token } from './core'
import { cssCustomProperty, cssTokenName } from './css'
import { activateCSSRegistration } from './registration'
import {
  consumeDeclaration,
  declaredCSSProperty,
  ensureDefinition,
} from './declare'

/** 同址属性和简写方向共用变量定义上的省略结果。跨址引用只继承变量。 */
export function localOmissions(
  input: unknown,
  context: JSSCompileContext,
  controller: ASTController,
): string[] {
  if (!isToken(input) || !input.state) return []
  const definition = consumeDeclaration(context, controller, cssCustomProperty(input))
  if (conditionAddressKey(definition.path) !== conditionAddressKey(context.conditionPath)) return []
  if (definition.pendingStates.size) {
    controller.defer(context.node, '属性等待同址变量的状态回调完成。')
    return []
  }
  return definition.omittedStates
}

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
): JSSValue | undefined {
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

  const reference = createJSSContent(() => token.toCSSString())
  const root = isJSSProducer(content)
    ? controller.getCompiledContent(node, content)
    : content
  if (root !== token || !token.state || key === undefined || propertyName(key).startsWith('--')) {
    consumeDeclaration(context, controller, target)
    return reference
  }
  const omitted = localOmissions(token, context, controller)
  if (!omitted.length) return reference
  const outputCondition = stateCondition(`&${stateOmissionSuffix(omitted)}`)

  // 同址变量重绑定沿用源声明已有的分支。
  if (!controller.has({ productTag: node }))
    controller.insert(
      { after: node, conditionPath: appendStateCondition(conditionPath, outputCondition) },
      [key, reference],
      { owner: node, productTag: node },
    )
  return undefined
}

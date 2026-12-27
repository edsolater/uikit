/**
 * Token 的 CSS 编译准备。
 *
 * 为实际消费建立定义与注册。
 *
 * 对象生命周期与每个声明位置的 CSS 接线分别处理。
 */
import {
  createJSSContent,
  type JSSCompileContext,
  type JSSValue,
} from '../content'
import type { ASTController } from '../compiler'
import { isToken, type Token } from './core'
import { cssCustomProperty, cssTokenName } from './css'
import { activateCSSRegistration } from './registration'
import {
  consumeDeclaration,
  declaredCSSProperty,
  ensureDefinition,
  prepareCSSDeclaration,
} from './declare'

/**
 * 解析当前位置的变量声明或引用，其他样式内容原样交还编译器。
 * @param input - 当前待解析的样式对象
 * @param context - 声明位置与角色
 * @param controller - 编译器开放的节点操作
 * @returns 声明的基础内容、作为键的变量名、作为值的变量引用或原输入
 */
export function prepareTokenContent(input: object, context: JSSCompileContext, controller: ASTController): unknown {
  return isToken(input)
    ? prepareToken(input, context, controller)
    : prepareCSSDeclaration(input, context, controller)
}

/**
 * 为当前消费位置准备变量。作为键使用时取得属性名称，作为值使用时取得变量引用。
 * @param token - 要声明或引用的变量
 * @param context - 声明位置与消费角色
 * @param controller - 发布定义的编译控制器
 * @returns 变量名或变量引用
 * @example
 * // 当前编译位置是 width: gap 的值，gap 是名为 gap 的 Token。
 * const reference = prepareToken(gap, context, controller)
 * if (hasJSSContentOutput(reference)) reference.toCSSString() // 'var(--gap)'
 */
function prepareToken(
  token: Token,
  context: JSSCompileContext,
  controller: ASTController,
): JSSValue {
  const { node, role } = context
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
  return createJSSContent(() => token.toCSSString())
}

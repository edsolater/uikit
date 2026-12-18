/**
 * Token 的 CSS 编译准备。
 *
 * 为实际消费建立根据地、状态与注册，并在准备稳定后统一确定输出类别。
 *
 * 对象生命周期与每个声明位置的 CSS 接线分别处理。
 */
import {
  createJSSContent,
  type JSSCompileContext,
  type JSSContent,
} from '../content'
import {
  appendStateCondition,
  condition,
  conditionAddressKey,
  type ConditionPath,
} from '../condition'
import { propertyName } from '../key'
import { omit } from '../rule'
import type { ASTController, JSSStyleNode } from '../compiler/contracts'
import { isToken, type Token } from './core'
import { cssCustomProperty, cssTokenName } from './css'
import { activateCSSRegistration } from './registration'
import {
  consumeDeclaration,
  cssHomePath,
  declaredCSSProperty,
  ensureDefinition,
} from './declare'

/** 本次编译实际访问的定义和位置；不跨会话保存消费关系。 */
export class TokenCompilation {
  private consumers = new Map<Token, Map<JSSStyleNode, boolean>>()

  constructor(private controller: ASTController) {}

  /**
   * 按编译位置准备 Token。声明键取得变量名，声明值按需要取得直接值或变量引用。
   * 需要变量时，先建立它的定义、状态和注册。
   *
   * @example
   * this.prepare(token, context)
   * // `min-height` 使用 Token `layout-height` 时，准备变量定义后交付：
   * // min-height: var(--layout-height);
   * @param token - 正在编译的样式值
   * @param context - 当前声明及其键值位置
   * @returns 可输出变量名、引用或直接值的样式表达式
   */
  prepare(token: Token, context: JSSCompileContext): JSSContent {
    let consumers = this.consumers.get(token)
    if (!consumers) {
      this.consumers.set(token, (consumers = new Map()))
      token._kind = undefined
    }
    const variable = this.needsProperty(token)
    consumers.set(context.node, variable)
    if (variable) {
      const target = cssCustomProperty(token)
      activateCSSRegistration(target, context, this.controller)
      if (context.role === 'declaration-key') {
        if (
          context.node.key === token &&
          !declaredCSSProperty(context.node) &&
          (context.node.content as { kind?: string } | undefined)?.kind !==
            'css-modification'
        )
          ensureDefinition(context.node, this.controller, target)
        return createJSSContent(() => cssTokenName(token))
      }
      consumeDeclaration(context, this.controller, target)
    }
    const reference = createJSSContent(
      resolve => token.toCSSString(resolve),
      variable ? [] : token.dependencies,
    )
    return variable
      ? this.publishPropertyOutsideOmittedStates(token, context, reference)
      : reference
  }

  /**
   * 同一主体的 CSS 属性直接使用带省略状态的 Token 时，插入只在其余状态生效的声明。
   * 返回 `omit` 省略原属性输出。变量定义仍由原声明准备，其他用法直接返回原引用。
   *
   * @example
   * this.publishPropertyOutsideOmittedStates(token, context, reference)
   * // .Example 的 min-height 引用 layout-height，且 plain: omit
   * // 生成 &:where(:not(&[data-appearance="plain"])) { min-height: var(--layout-height); }
   * @param token - 含状态配置的样式值
   * @param arg2 - 声明节点、属性和值所在的条件路径
   * @param reference - 原本要输出的引用
   * @returns 原引用或表示跳过原声明的 omit
   */
  private publishPropertyOutsideOmittedStates(
    token: Token,
    { node, key, content, conditionPath }: JSSCompileContext,
    reference: JSSContent,
  ): JSSContent {
    if (content !== token || key === undefined) return reference
    const outputCondition = getPropertyOutputCondition(token, conditionPath)
    if (!outputCondition || propertyName(key).startsWith('--'))
      return reference

    // 同址变量重绑定仍引用同名变量，沿用这个源声明已有的分支。
    if (!this.controller.has({ productTag: node }))
      this.controller.insert(
        {
          after: node,
          conditionPath: appendStateCondition(conditionPath, outputCondition),
        },
        [key, reference],
        { owner: node, productTag: node },
      )
    return omit
  }

  /**
   * 核对 Token 的输出类别。类别变化时通知受影响的声明重编，返回 true 让编译继续一轮。
   *
   * @example
   * this.settle() // 输出类别发生变化时为 true
   * // 后续声明要求 Token 成为变量时，原本读取直接值的声明改为读取变量。
   * @returns 是否还需继续编译
   */
  settle(): boolean {
    let changed = false
    const nodes = new Set(this.controller.nodes())
    for (const [token, consumers] of this.consumers) {
      const variable = this.needsProperty(token)
      token._kind = variable ? 'css-variable' : 'css-value'
      for (const [node, previous] of consumers) {
        if (!nodes.has(node) || !this.controller.usesContent(node, token)) {
          consumers.delete(node)
          continue
        }
        if (previous !== variable) {
          consumers.set(node, variable)
          node.compileRevision++
          changed = true
        }
      }
    }
    return changed
  }

  /**
   * CSS 身份来自当前定义与当前 AST 的声明或修改使用，不读取过去的自动名称。
   * @param token - 待判断的样式值
   * @returns 当前编译是否需要 CSS 变量
   * @example
   * this.needsProperty(token) // 判断本次编译是否要生成 CSS 变量
   */
  private needsProperty(token: Token): boolean {
    return (
      token.name !== undefined ||
      token.state !== undefined ||
      token.address !== undefined ||
      token.registration !== undefined ||
      this.controller
        .nodes()
        .some(node => isToken(node.key) && node.key === token)
    )
  }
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
  return condition(`&:where(:not(${omittedStateSelectors.sort().join(', ')}))`)
}

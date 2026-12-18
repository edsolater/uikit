/**
 * CSS 根据地的声明与状态发布。
 *
 * 保留原始基础、默认保障和状态产物，并通过 AST 查询有效声明。
 *
 * 让局部赋值与根据地状态遵循原生 CSS 作用域。
 */
import { assert, hasProperty, isFunction, result } from '@edsolater/fnkit'
import {
  resolveConditionPath,
  conditionAddressKey,
  appendStateCondition,
  type ConditionPath,
} from '../condition'
import {
  isJSSContent,
  type JSSCompileContext,
  type JSSContent,
  type JSSContentProtocol,
} from '../content'
import type { Declaration } from '../operations/declare'
import { keyPriority, propertyName, type JSSKey } from '../key'
import { isToken, token, type TokenInput, type TokenState } from './core'
import type { ContentView } from '../content'
import { cssCustomProperty, cssOperation, type CSSCustomProperty } from './css'

import type { ASTController, JSSStyleNode } from '../compiler/contracts'
import { omit } from '../rule'

/** 修改链绑定的真实声明及其结果；不持有局部依赖投影。 */
export interface CSSDefinition {
  node: JSSStyleNode
  path: ConditionPath
  variable?: CSSCustomProperty
  baseKey: JSSKey
  /**
   * 读取当前基础声明名；内部自动名可在坍缩前避让晚到的显式占用。
   * @returns 当前生效的基础声明名
   */
  getBaseName(): string
  baseNode?: JSSStyleNode
  stateProducts: Map<string, JSSStyleNode>
  consumers?: Set<JSSStyleNode>
  /**
   * 通知节点消费状态变化。
   * @param node - 消费该值的样式节点
   * @param active - 是否仍在使用
   */
  onConsume?: (node: JSSStyleNode, active: boolean) => void
}
/** 一条具备真实来源身份的 CSS 声明；基础内容在原位置完成编译。 */
interface CSSDeclaration extends JSSContentProtocol {
  kind: 'css-declaration'
  variable: CSSCustomProperty
  content: TokenInput
  dependencies: unknown[]
}
const definitions = new WeakMap<
  JSSStyleNode,
  { input: unknown; revision: number; signature: string; value: CSSDefinition }
>()
const bindings = new WeakMap<
  JSSStyleNode,
  Map<CSSCustomProperty, { definition: CSSDefinition; inputs: Set<unknown> }>
>()
export const cssProductRoles = new WeakMap<
  JSSStyleNode,
  'base' | 'state' | 'control' | 'result'
>()
/** 自动保障产物不是后写的新绑定，不参与截断已登记的修改。 */
export const automaticCSSDeclaration = {}

/**
 * 标记声明位置，方便比较前后两次是否有变化。
 * @param node - 当前样式声明
 * @returns 由属性名和完整条件路径拼成的字符串
 */
const declarationSignature = (node: JSSStyleNode) =>
  `${propertyName(node.key!)}:${conditionAddressKey(node.conditionPath)}`
/**
 * 选择根据地有效声明，排除修改控制项和派生基础产物。
 * @param controller - 查询当前节点队列
 * @param variable - 目标自定义属性
 * @param path - 定义所在的条件地址
 * @returns 选中的有效声明，找不到时无结果
 * @example
 * findHomeDeclaration(controller, variable, path) // 排除修改流程生成的中间声明
 */
const findHomeDeclaration = (
  controller: ASTController,
  variable: CSSCustomProperty,
  path: ConditionPath,
) => {
  const query = { key: variable.key, conditionPath: path }
  /**
   * 排除聚合节点和内部产物。
   * @param node - 待筛选的样式节点
   * @returns 该节点能否作为原始声明
   */
  const eligible = (node: JSSStyleNode) =>
    !node.aggregate &&
    !cssProductRoles.has(node) &&
    (node.content as { kind?: string } | undefined)?.kind !== 'css-modification'
  return (
    controller.findDeclaration(
      query,
      node => eligible(node) && node.productTag !== automaticCSSDeclaration,
    ) ??
    controller.findDeclaration(
      query,
      node => eligible(node) && node.productTag === automaticCSSDeclaration,
    )
  )
}

/**
 * 根据地使用与 rules 相同的条件输入，不推断 DOM 或选择器包含关系。
 * @param target - 变量定义及其指定位置
 * @param usagePath - 没有指定位置时沿用的使用地址
 * @returns 定义所在的条件路径
 */
export function cssHomePath(
  target: CSSCustomProperty,
  usagePath: ConditionPath,
): ConditionPath {
  if (target.address === undefined) return usagePath
  const targetConditionPath = resolveConditionPath(target.address)!
  return { targetConditionPath, stateConditionPath: [] }
}

/**
 * 同一 CSS 自定义属性保留最后一个有效贡献，不将重复赋值连接为列表。
 * @param values - 按声明顺序排列的候选项
 * @returns 输出时取最后一个有效值的 Token
 */
export const joinCSSPropertyValues = (values: ContentView[]): TokenInput =>
  token(values, {
    toCSSString: (items, resolve) =>
      items.map(resolve).findLast(output => output !== undefined),
  })

/**
 * 识别持有真实 CSS 目标的声明，普通内容的同名字段不构成声明协议。
 * @param input - 候选内容
 * @returns 是否为已绑定目标的 CSS 声明
 * @example
 * isCSSDeclaration('red') // false
 */
export const isCSSDeclaration = (input: unknown): input is CSSDeclaration =>
  hasProperty(input, 'kind', kind => kind === 'css-declaration') &&
  hasProperty(
    input,
    'variable',
    variable =>
      hasProperty(variable, 'token', isToken) &&
      cssCustomProperty(variable.token) === variable,
  )

/**
 * 读取显式声明绑定的 CSS 目标，不从名称借用另一份定义。
 * @param node - 当前样式节点
 * @returns 节点显式声明的目标，未绑定时为 undefined
 */
export const declaredCSSProperty = (
  node: JSSStyleNode,
): CSSCustomProperty | undefined =>
  isCSSDeclaration(node.content) ? node.content.variable : undefined

/**
 * 查找这条声明在本次编译中生成的 CSS 定义。
 * @param node - 原始声明节点
 * @returns 基础样式和状态样式的定义，尚未生成时为 undefined
 */
export const cssDefinition = (node: JSSStyleNode): CSSDefinition | undefined =>
  definitions.get(node)?.value

/**
 * 配对 CSS 目标与基础内容，保留声明来源以供修改和撤销。
 * @param variable - 目标属性
 * @param content - 初始内容
 * @returns 可登记的变量声明
 */
export function declareCSSProperty(
  variable: CSSCustomProperty,
  content: TokenInput,
): Declaration {
  const declaration: CSSDeclaration = {
    kind: 'css-declaration',
    variable,
    content,
    dependencies: [],
  }
  return [variable.key, declaration]
}

/**
 * 在指定位置查找变量声明。缺少时补一条，最后一个引用撤销后再释放。
 * @param context - 本次使用的位置
 * @param controller - 查找或补入声明的控制器
 * @param variable - 被引用的变量
 * @returns 当前使用位置对应的变量定义
 * @example
 * consumeDeclaration(context, controller, variable) // 已有定义时共享原声明
 */
export function consumeDeclaration(
  context: JSSCompileContext,
  controller: ASTController,
  variable: CSSCustomProperty,
): CSSDefinition {
  const path = cssHomePath(variable, context.conditionPath)
  const node =
    findHomeDeclaration(controller, variable, path) ??
    controller.insert(
      { before: context.node, conditionPath: path },
      declareCSSProperty(variable, variable.content),
      {
        owner: context.node,
        productTag: automaticCSSDeclaration,
      },
    )
  if (node !== context.node) controller.depend(node, { owner: context.node })
  const definition = ensureDefinition(node, controller, variable)
  assert(
    definition.baseNode !== context.node && definition.node !== context.node,
    'Token 根据地定义存在直接循环引用。',
  )
  let current = bindings.get(context.node)
  if (!current) {
    current = new Map()
    bindings.set(context.node, current)
    // 节点撤销时解除它与各个定义的绑定
    controller.onRemove(context.node, () => {
      for (const { definition: bound } of current!.values()) {
        bound.consumers?.delete(context.node)
        bound.onConsume?.(context.node, false)
      }
      current!.clear()
    })
    // 队列稳定后核对绑定是否仍然有效
    controller.addSettlementCheck(() => {
      let changed = false
      for (const [target, bound] of current!) {
        if (target.token._kind === 'css-value') bound.inputs.clear()
        for (const input of bound.inputs)
          if (!controller.usesContent(context.node, input))
            bound.inputs.delete(input)
        if (!bound.inputs.size) {
          bound.definition.consumers?.delete(context.node)
          bound.definition.onConsume?.(context.node, false)
          controller.release(bound.definition.node, { owner: context.node })
          current!.delete(target)
          changed = true
          continue
        }
        // 地址或名称改变后先修正原显式声明，再让消费按自己的根据地重新查询。
        const recorded = definitions.get(bound.definition.node)
        if (
          recorded &&
          recorded.signature !== declarationSignature(bound.definition.node)
        ) {
          ensureDefinition(bound.definition.node, controller, target)
          changed = true
        }
        if (
          findHomeDeclaration(
            controller,
            target,
            cssHomePath(target, context.node.conditionPath),
          ) !== bound.definition.node
        ) {
          context.node.compileRevision++
          changed = true
        }
      }
      return changed
    })
  }
  const previous = current.get(variable)
  if (previous?.definition !== definition) {
    previous?.definition.consumers?.delete(context.node)
    previous?.definition.onConsume?.(context.node, false)
    if (previous)
      controller.release(previous.definition.node, { owner: context.node })
    current.set(variable, { definition, inputs: new Set([context.input]) })
  } else {
    previous.inputs.add(context.input)
  }
  const consumers = (definition.consumers ??= new Set())
  consumers.add(context.node)
  definition.onConsume?.(context.node, true)
  return definition
}

/**
 * 为当前有效声明发布基础和自身状态，输入或位置变化后撤销旧产物再建立。
 * @param node - 实际生效的声明
 * @param controller - 读写样式队列
 * @param requested - 本次请求的变量
 * @returns 可供后续引用的定义
 * @example
 * ensureDefinition(node, controller, requested) // 同一声明未变时复用定义
 */
export function ensureDefinition(
  node: JSSStyleNode,
  controller: ASTController,
  requested: CSSCustomProperty,
): CSSDefinition {
  const previous = definitions.get(node)
  const signature = declarationSignature(node)
  if (
    previous &&
    previous.input === node.content &&
    previous.revision === node.compileRevision &&
    previous.signature === signature
  )
    return previous.value
  if (previous) {
    if (previous.value.baseNode !== node && previous.value.baseNode)
      controller.remove(previous.value.baseNode)
    for (const product of previous.value.stateProducts.values())
      controller.remove(product)
    for (const consumer of previous.value.consumers ?? [])
      if (consumer !== node) consumer.compileRevision++
  }
  const variable = declaredCSSProperty(node) ?? requested
  const baseContent = declaredCSSProperty(node)
    ? (node.content as CSSDeclaration).content
    : (node.content as TokenInput)
  const definition: CSSDefinition = {
    node,
    path: node.conditionPath,
    variable,
    getBaseName: () => propertyName(node.key!).slice(2),
    baseKey: {
      toCSSString: () => `--${definition.getBaseName()}`,
      priority: keyPriority(node.key!),
      join: joinCSSPropertyValues,
    },
    stateProducts: new Map(),
  }
  definitions.set(node, {
    input: node.content,
    revision: node.compileRevision,
    signature,
    value: definition,
  })
  const content = baseContent
  definition.baseNode = controller.insert(
    { before: node, conditionPath: node.conditionPath },
    [definition.baseKey, controller.getCompiledContentView(node, content)],
    {
      owner: node,
      productTag: definition,
      // 把新节点标记为基础值，关联当前定义
      initialize(product) {
        cssProductRoles.set(product, 'base')
        definitions.set(product, {
          input: product.content,
          revision: product.compileRevision,
          signature: declarationSignature(product),
          value: definition,
        })
      },
    },
  )
  // 非根据地显式赋值只建立当地基础；状态发布属于根据地。
  // 同根别名由 AST 统一匹配。
  if (
    controller
      .search({
        key: variable.key,
        conditionPath: cssHomePath(variable, node.conditionPath),
      })
      .includes(node)
  )
    publishHomeStates(
      controller,
      definition,
      baseContent === variable.content
        ? (variable.token.default as TokenInput)
        : baseContent,
      variable.states,
    )
  // 定义撤销时清理消费者的关联
  controller.onRemove(node, () => {
    for (const consumer of definition.consumers ?? [])
      if (consumer !== node) consumer.compileRevision++
  })
  return definition
}

/**
 * 将自身状态发布在根据地基础之后，保留声明键等级和撤销归属。
 * @param controller - 插入状态声明的控制器
 * @param definition - 当前变量定义
 * @param baseContent - 没有命中状态时的值
 * @param states - 各状态条件及对应规则
 * @example
 * publishHomeStates(controller, definition, baseContent, states) // 把状态声明插到基础值之后
 */
function publishHomeStates(
  controller: ASTController,
  definition: CSSDefinition,
  baseContent: TokenInput,
  states: TokenState | undefined,
): void {
  const node = definition.node
  let anchor = definition.node
  for (const [state, rule] of states ?? []) {
    if (rule === omit) continue
    const path = appendStateCondition(node.conditionPath, state)
    const content: JSSContent = cssOperation(
    // 沿引用寻找基础内容，避免重复访问
    (context, controller) => {
      let base = baseContent
      const seen = new Set<unknown>()
      while (!seen.has(base)) {
        seen.add(base)
        const compiled = controller.getCompiledContent(
          definition.node,
          base,
        ) as TokenInput
        if (compiled === base) break
        base = compiled
      }
      if (isFunction(base) && !isJSSContent(base)) {
        controller.defer(context.node, '状态等待根据地基础完成求值。')
        return
      }
      controller.setContent(
        context,
        isJSSContent(rule) ? rule : result<unknown>(rule, base),
      )
    })
    const product = controller.insert(
      { after: anchor!, conditionPath: path },
      [definition.baseKey, content],
      {
        owner: node,
        productTag: definition,
        initialize(product) {
          cssProductRoles.set(product, 'state')
        },
      },
    )
    definition.stateProducts.set(conditionAddressKey(path), product)
    anchor = product
  }
}

/**
 * 判断是否由当前节点负责输出 CSS 定义。
 * @param node - 原始声明节点
 * @returns 定义已登记并指向当前节点时为 true
 */
export const isCSSDefinitionControl = (node: JSSStyleNode): boolean =>
  definitions.has(node) && cssDefinition(node)?.node === node

/**
 * 在每个实际声明位置准备 CSS 声明及其基础内容。
 * @param input - 待准备的内容
 * @param context - 当前声明位置
 * @param controller - 操作节点的控制器
 * @returns 声明的基础内容，普通输入原样返回
 */
export function prepareCSSDeclaration(
  input: object,
  context: JSSCompileContext,
  controller: ASTController,
): unknown {
  if (!isCSSDeclaration(input)) return input
  ensureDefinition(context.node, controller, input.variable)
  return input.content
}

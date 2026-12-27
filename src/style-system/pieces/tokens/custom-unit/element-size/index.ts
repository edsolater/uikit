/** 以自身或父元素边框盒物理宽高的 1% 为长度单位。 */
import { getOrInsert } from '@edsolater/fnkit'
import { materializeDeclaration, type ASTController, type JSSContentNode, type JSSStyleNode } from '../../../../compiler'
import { outputConditionPath, type CSSConditionPath } from '../../../../condition'
import type { JSSScanContext } from '../../../../content'
import { propertyName, type JSSKey } from '../../../../key'
import type { Rule, Rules } from '../../../../rule'
import { token, cssTokenName, tokenConsumers, cssRegistrationDeclarations } from '../../../../token'
import { onStyleCommit, type InlineFields } from '../../../../style-commit'
import { markReference, observeSelectors, prepareSizeSelectors, type InlineSize, type SizeRequirement } from './size-observer'

/** 自身边框盒宽度与高度的 1%。 */
export const [sw, sh] = elementUnits('sw', 'sh', element => element)
/** 直接父元素边框盒宽度与高度的 1%。 */
export const [pw, ph] = elementUnits('pw', 'ph', element => element.parentElement)

type Sizes = Set<SizeRequirement>
type Reference = { names: Set<string>; first: number; groups: Sizes }

/**
 * 跳过字符串和注释，记录真实变量引用及其在原值中的位置。
 * @param css - 声明输出的样式文本
 * @returns 变量名和引用位置的迭代器
 */
function* variableReferences(css: string) {
  for (const match of css.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\/|(?<![\w-])var\(\s*(--[\w-]+)/gi))
    if (match[1]) yield { name: match[1], index: match.index + 4 }
}

const scans = new WeakSet<Rules>()
let reading: Map<string, SizeRequirement> | undefined

/**
 * 同址声明可能经过 join。用输出地址对齐真实声明，实例字段保留各自的身份。
 * @param path - 输出条件路径
 * @param key - 声明的属性键
 * @returns 对齐输出与来源的地址标识
 */
const address = (path: CSSConditionPath, key?: JSSKey) =>
  JSON.stringify([path.map(part => part.header), key && propertyName(key)])

function sourceOf(node: JSSStyleNode, fields?: InlineFields) {
  return fields?.names.get(node.content) ?? address(outputConditionPath(node.conditionPath), node.key)
}

/**
 * 同一快照只登记一次提交动作，不在扫描或纯编译阶段接触 DOM。
 * @param context - 尺寸单位的扫描位置
 * @param ast - 用于追踪声明来源的控制器
 */
function scanSize(context: JSSScanContext, ast: ASTController) {
  if (scans.has(context.root)) return
  scans.add(context.root)
  onStyleCommit(context.root, (nodes, document, fields) =>
    prepareSizes(document, ast, nodes, fields))
}

/**
 * 只为最终输出中实际使用的尺寸单位准备观察。
 * @param document - 样式即将提交到的文档
 * @param ast - 查询声明来源及其消费者的编译控制器
 * @param nodes - 按输出顺序读取的已编译声明
 * @param fields - 实例内联字段，静态样式不传
 * @returns 在提交后建立观察、在来源退出时解除观察的操作
 * @example
 * const sizes = prepareSizes(document, ast, nodes)
 * sizes.apply() // 开始观察实际使用尺寸单位的元素
 */
function prepareSizes(
  document: Document,
  ast: ASTController,
  nodes: JSSContentNode[],
  fields?: InlineFields,
) {
  const selectors = new Map<string, Sizes>()
  const references = fields && new Map<string, Reference>()
  const previous = reading
  const used = new Map<string, SizeRequirement>()
  reading = used
  try {
    // 保持原声明读取顺序。只记录被最终内容读取的单位，手写同名字符串不会产生需求。
    for (const node of nodes) {
      const field = fields?.names.get(node.content)
      used.clear()
      const output = materializeDeclaration(node)
      if (!used.size && !fields) continue
      const css = field && fields ? fields.values[field] : output
      if (typeof css !== 'string') continue
      const groups: Sizes = new Set()
      const names = references && new Set<string>()
      let first = 0
      for (const { name, index } of variableReferences(css)) {
        first ||= index
        names?.add(name)
        const group = used.get(name)
        if (group) groups.add(group)
      }
      if (references && names) {
        if (first) references.set(field ?? address(node.conditionPath, node.key), { names, first, groups })
      } else if (groups.size) {
        prepareSizeSelectors(document, node.conditionPath, groups, selectors)
      }
    }
  } finally {
    reading = previous
  }
  const bindings = fields && references?.size
    ? locateInlineFields(ast.nodes(), fields, references)
    : []
  return observeSelectors(document, selectors, bindings)
}

/**
 * 沿变量依赖找出需要观察的实例字段，把引用标记写回这些字段，避免同名变量跨地址串用。
 * @param declarations - 提交时的声明节点
 * @param fields - 实例正在写入的内联字段
 * @param references - 每个输出字段实际引用的变量和尺寸组
 * @returns 带有引用标记的实例观察项
 * @example
 * const bindings = locateInlineFields(ast.nodes(), fields, references)
 * bindings.length // 需要观察的实例字段数
 */
function locateInlineFields(
  declarations: JSSStyleNode[],
  fields: InlineFields,
  references: Map<string, Reference>,
) {
  const inline: InlineSize[] = []
  const dependencies = new Map<string, Set<string>>()
  for (const node of declarations) {
    if (!node.key) continue
    for (const { consumer, base } of tokenConsumers(node)) {
      const target = sourceOf(consumer, fields)
      if (!references.get(target)?.names.has(propertyName(node.key))) continue
      const sources = getOrInsert(dependencies, target, () => new Set<string>())
      if (base) sources.add(sourceOf(base))
    }
  }
  for (const field of fields.names.values()) {
    const value = fields.values[field]
    const reference = references.get(field)
    if (!reference || typeof value !== 'string') continue
    const groups: Sizes = new Set()
    const sources = new Set([field])
    for (const source of sources) {
      for (const group of references.get(source)?.groups ?? []) groups.add(group)
      for (const dependency of dependencies.get(source) ?? []) sources.add(dependency)
    }
    if (!groups.size) continue
    const marked = markReference(value, reference.first)
    fields.values[field] = marked
    inline.push({ field, value: marked.trim(), groups, matches: new Set() })
  }
  return inline
}

/**
 * 使用任意一个单位就注册整组变量，避免从祖先继承测量值。
 * @param width - 宽度单位名称
 * @param height - 高度单位名称
 * @param target - 从使用位置选择被测元素
 * @returns 宽度与高度单位组成的有序对
 * @example
 * const [w, h] = elementUnits('example-w', 'example-h', element => element)
 * cssTokenName(w) // 宽度变量的 CSS 名称
 */
function elementUnits(width: string, height: string, target: SizeRequirement['target']) {
  const w = unit(width)
  const h = unit(height)
  const size: SizeRequirement = { target, variables: [cssTokenName(w), cssTokenName(h)] }
  // 宽高共享描述符，各自在 @property 中禁止继承。
  const descriptors = cssRegistrationDeclarations({ syntax: '*', inherits: false })
  const registration: Rules = size.variables.flatMap(variable =>
    descriptors.map<Rule>(([key, value]) => [[`@property ${variable}`], key, value]),
  )
  return [w, h] as const

  /**
   * 记录扫描和输出阶段实际用到的尺寸单位。
   * @param name - 当前单位的名称
   * @returns 按需参与尺寸观察的普通 Token
   * @example
   * const horizontal = unit(width)
   * cssTokenName(horizontal) // 当前宽度单位对应的变量名
   */
  function unit(name: string) {
    const value = token(undefined, {
      name,
      onFirstScan: (): Rules => registration,
      onScan(context, ast) {
        if (context.input === value && context.role === 'declaration-content')
          scanSize(context, ast)
      },
    })
    // join 可能只保留一项。只有输出时真正读取的单位才参与匹配。
    const output = value.toCSSString
    value.toCSSString = resolve => {
      reading?.set(cssTokenName(value), size)
      return output(resolve)
    }
    return value
  }
}

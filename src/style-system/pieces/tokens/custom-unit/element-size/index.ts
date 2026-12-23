/** 以自身或父元素边框盒物理宽高的 1% 为长度单位。 */
import { getOrInsert } from '@edsolater/fnkit'
import type { ASTController, JSSContentNode, JSSStyleNode } from '../../../../compiler/contracts'
import { contentToCSSString } from '../../../../compiler/content-nodes-to-css-string'
import { outputConditionPath, type CSSConditionPath } from '../../../../condition'
import type { JSSScanContext } from '../../../../content'
import { propertyName, type JSSKey } from '../../../../key'
import type { Rule, Rules } from '../../../../rule'
import { token } from '../../../../token'
import { cssTokenName } from '../../../../token/css'
import { cssDefinition } from '../../../../token/declare'
import { cssRegistrationDeclarations } from '../../../../token/registration'
import { onStyleCommit, type InlineFields } from '../../../../style-commit'
import { markReference, observeSelectors, prepareSizeSelectors, type InlineSize, type SizeRequirement } from './size-observer'

/** 自身边框盒宽度与高度的 1%。 */
export const [sw, sh] = elementUnits('sw', 'sh', element => element)
/** 直接父元素边框盒宽度与高度的 1%。 */
export const [pw, ph] = elementUnits('pw', 'ph', element => element.parentElement)

type Sizes = Set<SizeRequirement>
type Reference = { names: Set<string>; first: number; groups: Sizes }

/** 跳过字符串和注释，记录真实变量引用及其在原值中的位置。 */
function* variableReferences(css: string) {
  for (const match of css.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\/|(?<![\w-])var\(\s*(--[\w-]+)/gi))
    if (match[1]) yield { name: match[1], index: match.index + 4 }
}

const scans = new WeakSet<Rules>()
let reading: Map<string, SizeRequirement> | undefined

/** 同址声明可能经过 join。用输出地址对齐真实声明，实例字段保留各自的身份。 */
const address = (path: CSSConditionPath, key?: JSSKey) =>
  JSON.stringify([path.map(part => part.header), key && propertyName(key)])

function sourceOf(node: JSSStyleNode, fields?: InlineFields) {
  return fields?.names.get(node.content) ?? address(outputConditionPath(node.conditionPath), node.key)
}

/** 同一快照只登记一次提交动作，不在扫描或纯编译阶段接触 DOM。 */
function scanSize(context: JSSScanContext, ast: ASTController) {
  if (scans.has(context.root)) return
  scans.add(context.root)
  onStyleCommit(context.root, (nodes, document, fields) =>
    prepareSizes(document, ast, nodes, fields))
}

/** 扫描过的候选可能被撤销、覆盖或在格式化时丢弃。只采用仍在输出中的引用。 */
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
      node.content = contentToCSSString(node.content, node.compiledContents)
      if (!used.size && !fields) continue
      const css = field && fields ? fields.values[field] : node.content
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

/** 具名材料沿原有定义与消费者关系回查，避免同名变量跨地址串用。 */
function locateInlineFields(
  declarations: JSSStyleNode[],
  fields: InlineFields,
  references: Map<string, Reference>,
) {
  const inline: InlineSize[] = []
  const dependencies = new Map<string, Set<string>>()
  for (const node of declarations) {
    const definition = cssDefinition(node)
    if (!definition || definition.node !== node || !node.key) continue
    for (const consumer of definition.consumers ?? []) {
      const target = sourceOf(consumer, fields)
      if (!references.get(target)?.names.has(propertyName(node.key))) continue
      const sources = getOrInsert(dependencies, target, () => new Set<string>())
      for (const branch of [definition.baseNode, ...definition.stateProducts.values()])
        if (branch) sources.add(sourceOf(branch))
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

/** 使用任意一个单位就注册整组变量，避免从祖先继承测量值。 */
function elementUnits(width: string, height: string, target: SizeRequirement['target']) {
  const w = unit(width)
  const h = unit(height)
  const size: SizeRequirement = { target, variables: [cssTokenName(w), cssTokenName(h)] }
  const registration: Rules = size.variables.flatMap(variable =>
    cssRegistrationDeclarations({ syntax: '*', inherits: false }).map<Rule>(
      ([key, value]) => [[`@property ${variable}`], key, value],
    ),
  )
  return [w, h] as const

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

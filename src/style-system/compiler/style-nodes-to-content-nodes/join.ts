/**
 * 本次内容编译的同址声明连接器。
 *
 * 核对有序输入快照、连接贡献并维护结果历史与输出选择。
 *
 * 让隐藏结果保留依赖来源，失效时完整撤销全部历史。
 */
import { createCompiledContent } from '../compiled-content'
import { isString, assert } from '@edsolater/fnkit'
import { conditionAddressKey } from '../../condition'
import { type JSSKeyDefinition, type JSSKeyObject } from '../../key-definition'
import { keyPriority, propertyName, type JSSKey,  } from '../../key'
import type { ASTSession } from '../ast-controller'
import { contentToCSSString } from '../content-nodes-to-css-string'
import { keyRegistry } from '../../key-registry'
import { joinTokens } from '../../pieces/token-factory/list'
import { isCSSDefinitionControl } from '../../token/declare'
import type {
  JSSStyleNode,
  JSSContentNode,
  ContentCompilationRecord,
} from '../contracts'

/** 业务连接回调前的一项声明输入；用于生成本次结果并核对后续失效。 */
interface InputSnapshot {
  key: JSSKey | undefined
  join: JSSKeyObject['join']
  content: unknown
  revision: number
  priority: number
  effective: boolean
}

/**
 * 只缩写同地址、同等级且连续收齐的长属性，避免改变其他声明的层叠次序。
 * @param nodes - 有序内容节点
 * @param index - 尝试合并的起点
 * @param shorthands - 允许使用的缩写定义
 * @returns 合并后的节点和占用范围，不能合并时无结果
 * @example
 * compactShorthandAt(nodes, index, shorthands) // 连续长属性齐全时合为一项
 */
function compactShorthandAt(
  nodes: JSSContentNode[],
  index: number,
  shorthands: JSSKeyDefinition[],
): { node: JSSContentNode; length: number } | undefined {
  const first = nodes[index]
  if (first.key === undefined) return
  const name = propertyName(first.key)
  for (const key of shorthands) {
    const shorthand = key.shorthand
    if (shorthand?.longhands[0]?.name !== name) continue
    const group = nodes.slice(index, index + shorthand.longhands.length)
    if (
      group.length !== shorthand.longhands.length ||
      !group.every(
        // 查找对应位置的长属性声明
        (node, position) =>
          node.key !== undefined &&
          propertyName(node.key) === shorthand.longhands[position].name &&
          keyPriority(node.key) === keyPriority(first.key) &&
          node.conditionPath.length === first.conditionPath.length &&
          node.conditionPath.every(
            (part, layer) => part.header === first.conditionPath[layer].header,
          ),
      )
    ) continue
    // 含变量或声明关键字时，单条失效与整组缩写失效的效果可能不同。
    const values = group.map(node => node.content)
    if (!values.every(value => shorthand.isLiteral(value))) continue
    const count = shorthand.positions.findIndex(pattern =>
      pattern.every((part, position) => values[part] === values[position]),
    ) + 1
    if (count > 0)
      return {
        node: { ...first, key, content: values.slice(0, count).join(' ') },
        length: group.length,
      }
  }
}

/**
 * 同址连接的输入快照与结果历史。
 * 输入 Map 保留贡献顺序；最后结果输出，旧结果保留依赖来源。
 */
interface JoinRecord {
  inputs: Map<JSSStyleNode, InputSnapshot>
  anchor: JSSStyleNode
  results: JSSStyleNode[]
}

/**
 * 捕获有序输入，一次选择最高等级有效贡献、连接规则及其最后位置。
 * 输掉的贡献仍保留失效快照，不改变获选声明与状态之间的顺序。
 * @param nodes - 同址声明及顺序
 * @param compiledContents - 各声明的编译结果
 * @returns 全部输入、获选项、连接方法和插入位置
 * @example
 * captureInputs(nodes, compiledContents).selected // 只取最高有效等级的声明
 */
function captureInputs(
  nodes: Iterable<JSSStyleNode>,
  compiledContents: (
    node: JSSStyleNode,
  ) => WeakMap<object, ContentCompilationRecord>,
): {
  inputs: Map<JSSStyleNode, InputSnapshot>
  selected: Map<JSSStyleNode, InputSnapshot>
  anchor: JSSStyleNode
  join: JSSKeyObject['join']
} {
  const inputs = new Map<JSSStyleNode, InputSnapshot>()
  for (const node of nodes) {
    inputs.set(node, {
      key: node.key,
      join:
        isString(node.key) || !node.key || !('join' in node.key)
          ? undefined
          : node.key.join,
      content: node.content,
      revision: node.compileRevision,
      priority: keyPriority(node.key),
      effective:
        contentToCSSString(node.content, compiledContents(node)) !== undefined,
    })
  }
  return selectContributions(inputs)
}

/**
 * 按声明顺序选择最高等级的有效输入，只核对胜出者的连接规则。
 * @param inputs - 同址声明的有序快照
 * @returns 所有快照、胜出项及其输出位置和连接规则
 * @example
 * selectContributions(inputs).anchor // 无有效输入时沿用最后一个声明的位置
 */
function selectContributions(inputs: Map<JSSStyleNode, InputSnapshot>) {
  /** 当前最高等级的有效贡献，只有最终胜出者参与连接规则核对。 */
  const selected = new Map<JSSStyleNode, InputSnapshot>()
  /** 获选贡献采用的连接规则；遇到更高等级时一同重选。 */
  const joiners = new Set<NonNullable<JSSKeyObject['join']>>()
  /** 尚无有效贡献时，任何有效等级都可以接管选择。 */
  let priority = -Infinity
  const first = inputs.keys().next().value!
  /** 所有输入的末位，无有效贡献时仍沿用原来的输出位置。 */
  let last = first
  /** 最后一个获选贡献的位置。 */
  let anchor: JSSStyleNode | undefined
  for (const [node, input] of inputs) {
    last = node
    if (!input.effective || input.priority < priority) continue
    if (input.priority > priority) {
      priority = input.priority
      selected.clear()
      joiners.clear()
    }
    selected.set(node, input)
    anchor = node
    if (input.join) joiners.add(input.join)
  }
  /** 冲突说明仍以首个输入的属性为准。 */
  assert(
    joiners.size <= 1,
    `同名 JSSKey 的组合规则冲突：${propertyName(inputs.get(first)!.key!)}。`,
  )
  return {
    inputs,
    selected,
    anchor: anchor ?? last,
    join: joiners.values().next().value,
  }
}

/** 本次编译的同址连接；拥有输入快照与历史来源，只选择最新结果输出。 */
export class Join {
  private records = new Map<string, JoinRecord>()
  private recordOf = new WeakMap<JSSStyleNode, JoinRecord>()
  private shorthands = [...new Set(Object.values(keyRegistry))].filter(key => key.shorthand)

  /**
   * 绑定当前队列及原贡献已经完成的解析结果，不接管内容编译进度。
   * @param session - 当前样式队列
   * @param compiledContents - 查询各位置的编译结果
   */
  constructor(
    private session: ASTSession,
    private compiledContents: (
      node: JSSStyleNode,
    ) => WeakMap<object, ContentCompilationRecord>,
  ) {}

  /**
   * 队列稳定后，撤销失效的合并结果，再合并新增声明。有变化就再编译一轮。
   * @returns 本轮是否改变了队列
   */
  update(): boolean {
    const groups = this.collectGroups()
    if (this.invalidate(groups)) return true
    let changed = false
    for (const [address, group] of groups)
      if (this.join(address, group)) changed = true
    return changed
  }

  /**
   * 判断合并后在哪个节点输出。
   * @param node - 候选节点
   * @returns 未参与合并，或排在合并结果末尾时为 true
   */
  isOutput(node: JSSStyleNode): boolean {
    const record = this.recordOf.get(node)
    return !record || record.results.at(-1) === node
  }

  /**
   * 将完整且可等价写成缩写的声明放回原位，例如将同址的行、列间距写成 gap。
   * @param nodes - 已编译的节点列表
   * @returns 用等价缩写替换后的有序节点
   */
  compactShorthands(nodes: JSSContentNode[]): JSSContentNode[] {
    const output: JSSContentNode[] = []
    for (let index = 0; index < nodes.length; ) {
      const compact = compactShorthandAt(nodes, index, this.shorthands)
      output.push(compact?.node ?? nodes[index])
      index += compact?.length ?? 1
    }
    return output
  }

  /**
   * 从当前输出队列收集原贡献及其顺序，不把历史结果再次算作输入。
   * @returns 按地址分组的原始贡献和位置
   * @example
   * this.collectGroups() // 排除上次合并生成的节点
   */
  private collectGroups(): Map<string, Map<JSSStyleNode, number>> {
    const groups = new Map<string, Map<JSSStyleNode, number>>()
    for (const node of this.session.nodes) {
      const record = this.recordOf.get(node)
      if (
        node.key === undefined ||
        isCSSDefinitionControl(node) ||
        (record && !record.inputs.has(node))
      )
        continue
      const address = JSON.stringify([
        conditionAddressKey(node.conditionPath),
        propertyName(node.key),
      ])
      let group = groups.get(address)
      if (!group) groups.set(address, (group = new Map()))
      group.set(node, group.size)
    }

    return groups
  }

  /**
   * 核对本次输入位置、Key、join、Content 与 revision 是否仍保留原快照。
   * @param record - 上次的合并记录
   * @param group - 当前同址声明
   * @returns 是否可以继续用上次的合并结果
   * @example
   * this.matches(record, group) // 输入未变时为 true
   */
  private matches(
    record: JoinRecord,
    group: Map<JSSStyleNode, number> | undefined,
  ): boolean {
    let previousPosition = -1
    for (const [node, snapshot] of record.inputs) {
      const position = group?.get(node)
      if (
        position === undefined ||
        position <= previousPosition ||
        node.key !== snapshot.key ||
        (isString(node.key) || !node.key || !('join' in node.key)
          ? undefined
          : node.key.join) !== snapshot.join ||
        node.content !== snapshot.content ||
        node.compileRevision !== snapshot.revision ||
        keyPriority(node.key) !== snapshot.priority
      ) {
        return false
      }
      previousPosition = position
    }
    return true
  }

  /**
   * 撤销全部失效历史和输入定位；清理可能编辑队列，之后必须重新分组。
   * @param groups - 本轮仍存在的声明组
   * @returns 本轮是否撤销过合并结果
   * @example
   * this.invalidate(groups) // 移除不再有效的结果
   */
  private invalidate(groups: Map<string, Map<JSSStyleNode, number>>): boolean {
    let changed = false
    for (const [address, record] of this.records) {
      const group = groups.get(address)
      const latest = record.results.at(-1)!
      if (this.matches(record, group) && this.session.isAlive(latest)) {
        this.session.move(latest, record.anchor, 'after')
        continue
      }
      for (const result of [...record.results].reverse()) {
        this.session.remove(result)
        this.recordOf.delete(result)
      }
      for (const input of record.inputs.keys()) this.recordOf.delete(input)
      this.records.delete(address)
      changed = true
    }
    return changed
  }

  /**
   * 为至少两项贡献连接一次结果；以业务回调前的实际输入登记快照与历史来源。
   * @param address - 同址声明的分组标识
   * @param group - 该地址的输入及顺序
   * @returns 本次是否生成了新的合并结果
   * @example
   * this.join(address, group) // 组合这一组声明
   */
  private join(address: string, group: Map<JSSStyleNode, number>): boolean {
    if (group.size < 2) return false
    const nodes = [...group.keys()]
    const firstKey = nodes[0].key!
    const name = propertyName(firstKey)
    if (
      this.shorthands.some(
      // 查找直接或间接包含该属性的缩写
      shorthand =>
        shorthand.name === name ||
        shorthand.shorthand?.longhands.some(side => side.name === name),
      ) &&
      nodes.every(
        // 检查声明的优先级与合并条件是否一致
        ({ key }) =>
          keyPriority(key) === keyPriority(firstKey) &&
          (isString(key) || !key || !('join' in key) || !key.join),
      )
    )
      return false // 缩写和它的原生长属性各自参与层叠，不连接成逗号列表。
    const previous = this.records.get(address)
    if (previous && previous.inputs.size === group.size) return false
    const { inputs, selected, anchor, join } = captureInputs(
      group.keys(),
      this.compiledContents,
    )
    const content = this.createContent(selected, join)
    this.publish(address, inputs, anchor, content, previous)
    return true
  }

  /**
   * 只为已选择的同级贡献建立位置内容视图，再调用原 Key.join 或默认数组聚合。
   * @param selected - 选中的同级声明
   * @param join - 样式键提供的合并方法
   * @returns 合并得到的内容
   */
  private createContent(
    selected: Map<JSSStyleNode, InputSnapshot>,
    join: JSSKeyObject['join'],
  ): unknown {
    const values = Array.from(selected, ([node, input]) =>
      createCompiledContent(input.content, this.compiledContents(node)),
    )
    return join ? join(values) : joinTokens(values)
  }

  /**
   * 将结果放在获选贡献的最后位置，全部输入继续作为来源参与撤销与恢复。
   * @param address - 输出地址
   * @param inputs - 参与合并的各项声明
   * @param anchor - 获选输入中的最后一项
   * @param content - 合并结果
   * @param previous - 要替换的旧记录
   * @example
   * this.publish(address, inputs, anchor, content, previous) // 更新该地址的输出
   */
  private publish(
    address: string,
    inputs: Map<JSSStyleNode, InputSnapshot>,
    anchor: JSSStyleNode,
    content: unknown,
    previous: JoinRecord | undefined,
  ): void {
    const result = this.session.insert(
      anchor,
      this.session.insertionIdentity(anchor),
      anchor.conditionPath,
      inputs.get(anchor)!.key,
      content,
      anchor,
      'after',
      undefined,
      node => {
        node.aggregate = true
      },
    )
    const record = previous ?? { inputs, anchor, results: [] }
    record.inputs = inputs
    record.anchor = anchor
    for (const node of inputs.keys()) {
      this.session.own(node, result)
      this.recordOf.set(node, record)
    }
    record.results.push(result)
    this.recordOf.set(result, record)
    this.records.set(address, record)
  }
}

/**
 * 编译会话的 AST 控制器与节点来源管理。
 *
 * 提供节点查询、输入变化通知、队列编辑与级联撤销。
 *
 * 节点不再输出时，仍可能是其他节点的来源。只有撤销它，才清理相关依赖。
 */
import { assert, isObjectLike } from '@edsolater/fnkit'
import { createCompiledContent } from './compiled-content'
import { conditionAddressKey, type ConditionPath } from '../condition'
import { keyPriority, propertyName, type JSSKey } from '../key'
import type { JSSCompileContext } from '../content'
import type { DeclarationValues } from './style-nodes-to-content-nodes/atom'
import type {
  JSSStyleNode,
  ASTController,
  ASTQuery,
  ASTPosition,
  ContentCompilationRecord,
} from './contracts'

/** 一个声明角色的原输入与各嵌套内容记录。 */
export interface RoleCompilationState {
  input: unknown
  contents: WeakMap<object, ContentCompilationRecord>
  visitedContents: Set<object>
  complete: boolean
}

/** 本次会话中一个节点的两个角色及失效版本。 */
export interface StyleNodeCompileState {
  version: number
  address: string
  key: RoleCompilationState
  content: RoleCompilationState
}

const maximumStyleNodeCount = 100_000

/**
 * 为本次编译建立无当前位置的队列控制器。
 * @param session - 本次编译的节点会话
 * @returns 读写当前样式队列的控制器
 * @example
 * createASTController(session) // 后续插入和查询共用同一队列
 */
export function createASTController(session: ASTSession): ASTController {
  /**
   * 固定本次查询的名称与地址，为收集与存在判断提供同一匹配规则。
   * @param query - 目标属性名和条件地址
   * @returns 检查单个节点是否匹配的函数
   * @example
   * matching(query)(node) // 判断节点是否符合查询条件
   */
  const matching = (query: ASTQuery): ((node: JSSStyleNode) => boolean) => {
    const name = query.key === undefined ? undefined : propertyName(query.key)
    const address =
      query.conditionPath === undefined
        ? undefined
        : conditionAddressKey(query.conditionPath)
    /**
     * 判断路径是否只指向根且不带状态。
     * @param path - 要检查的条件路径
     * @returns 仅匹配 :root 和 :where(:root)
     */
    const root = (path: ConditionPath): boolean =>
      !path.stateConditionPath.length &&
      path.targetConditionPath.length === 1 &&
      [':root', ':where(:root)'].includes(path.targetConditionPath[0].header)
    return node =>
      (name === undefined ||
        (node.key !== undefined && propertyName(node.key) === name)) &&
      (address === undefined ||
        conditionAddressKey(node.conditionPath) === address ||
        (query.conditionPath !== undefined &&
          root(query.conditionPath) &&
          root(node.conditionPath))) &&
      (query.productTag === undefined ||
        node.productTag === query.productTag) &&
      (query.resourceAddress === undefined ||
        node.resourceAddress === query.resourceAddress)
  }
  return {
    // 改写正在编译的键或值
    setContent(context, content) {
      const role = context.role === 'declaration-key' ? 'key' : 'content'
      const record = session.compilations
        .get(context.node)
        ?.[role].contents.get(context.input)
      assert(
        session.isAlive(context.node) && record?.notifyingContext === context,
        '只能操作当前通知的内容位置。',
      )
      record.content = content
    },
    // 复用已编译的内容，避免再次求值
    getCompiledContent: (node, input) => {
      if (!isObjectLike(input)) return input
      const record = session.compilations.get(node)?.content.contents.get(input)
      return record ? record.content : input
    },
    // 为输出视图复用当前位置的编译结果
    getCompiledContentView: (node, input) =>
      createCompiledContent(
        input,
        () => session.compilations.get(node)?.content.contents ?? new WeakMap(),
      ),
    // 查询已记录的替代内容和依赖
    getContentCompilation: (node, input) =>
      isObjectLike(input)
        ? session.compilations.get(node)?.content.contents.get(input)
        : undefined,
    // 检查节点是否用到了指定内容
    usesContent: (node, input) => {
      if (!isObjectLike(input)) return false
      const state = session.compilations.get(node)
      return Boolean(
        state?.key.visitedContents.has(input) ||
        state?.content.visitedContents.has(input),
      )
    },
    search: query => session.nodes.filter(matching(query)),
    has: query => session.nodes.some(matching(query)),
    // 在符合条件的声明里选出优先级最高的一条
    findDeclaration(query, accept) {
      const matches = matching(query)
      let selected: JSSStyleNode | undefined
      for (const node of session.nodes) {
        if (!matches(node) || !accept(node)) continue
        if (!selected) {
          selected = node
          continue
        }
        /**
         * 区分根选择器的优先级。
         * @param node - 待比较的声明
         * @returns 单独的 :root 为 1，其他为 0
         */
        const rootSpecificity = (node: JSSStyleNode) =>
          node.conditionPath.targetConditionPath.length === 1 &&
          node.conditionPath.targetConditionPath[0].header === ':root'
            ? 1
            : 0
        const rank =
          rootSpecificity(node) - rootSpecificity(selected) ||
          keyPriority(node.key!) - keyPriority(selected.key!) ||
          session.compareOrder(node, selected)
        if (rank > 0) selected = node
      }
      return selected
    },
    nodes: () => session.nodes.slice(),
    observeNodes: observe => session.observeNodes(observe),
    compareOrder: (left, right) => session.compareOrder(left, right),
    // 紧挨指定节点插入声明，记住生成它的来源
    insert(position, [key, content], provenance) {
      const direction = position.after ? 'after' : 'before'
      const anchor = position.before ?? position.after!
      const identity =
        provenance.identity === undefined
          ? session.insertionIdentity(provenance.owner)
          : `${provenance.owner.identity}/rewrite/${provenance.identity}`
      return session.insert(
        provenance.owner,
        identity,
        position.conditionPath,
        key,
        content,
        anchor,
        direction,
        provenance.productTag,
        // 标记资源地址并执行调用方的初始化
        node => {
          node.resourceAddress = provenance.resourceAddress
          provenance.initialize?.(node)
        },
      )
    },
    // 把节点移到指定位置
    move: (node, position) =>
      session.move(
        node,
        position.before ?? position.after!,
        position.after ? 'after' : 'before',
      ),
    remove: (node, options) =>
      options?.from === 'output' ? session.detach(node) : session.remove(node),
    depend: (node, options) => session.own(options.owner, node),
    release: (node, options) => session.release(options.owner, node),
    onRemove: (node, cleanup) => session.onRemove(node, cleanup),
    defer: (node, message) => {
      node.deferredReason = new Error(message)
    },
    addSettlementCheck: check => session.settlementChecks.add(check),
  }
}

/** 保存一次编译中的节点来源和撤销生命周期。 */
export class ASTSession {
  identity: object = {}
  /**
   * 本次节点编译的唯一位置账本；
   * 节点编译维护进度，Controller 操作其中的当前内容。
   */
  compilations = new WeakMap<JSSStyleNode, StyleNodeCompileState>()
  /** 原声明与派生节点在本轮共享求值结果。 */
  declarationValues = new WeakMap<object, DeclarationValues>()
  /** 对象生命周期每会话只执行一次；位置记录分别消费同一份替代结果。 */
  objectCompilations = new WeakMap<object, ContentCompilationRecord>()
  settlementChecks = new Set<() => boolean>()
  private owners = new Map<JSSStyleNode, Set<JSSStyleNode>>()
  private products = new Map<JSSStyleNode, Set<JSSStyleNode>>()
  private removalCallbacks = new WeakMap<JSSStyleNode, Set<() => void>>()
  private insertionCounts = new WeakMap<JSSStyleNode, number>()
  private roots: Set<JSSStyleNode>
  private liveNodes: Set<JSSStyleNode>
  private outputNodes: Set<JSSStyleNode>
  private nodeObservers = new Set<
    (node: JSSStyleNode, present: boolean) => void
  >()
  private trackedNodes = new WeakSet<JSSStyleNode>()
  private order = new WeakMap<JSSStyleNode, number>()

  /**
   * 建立样式队列，记住初始节点及其顺序。
   * @param nodes - 按声明顺序排列的初始节点
   * @example
   * new ASTSession([first, second]) // 保留两个节点的初始顺序
   */
  constructor(public nodes: JSSStyleNode[]) {
    this.roots = new Set(nodes)
    this.liveNodes = new Set(nodes)
    this.outputNodes = new Set(nodes)
    // 为源节点设置稳定身份和编译版本
    nodes.forEach((node, index) => {
      node.identity ??= `source/${index}`
      node.compileRevision ??= 0
      this.order.set(node, index)
      this.track(node)
    })
  }

  /**
   * 先按顺序把现有节点传给回调。之后增删节点或改变节点输入时，继续通知。
   * @param observe - 接收节点及其是否仍在输出队列中
   */
  observeNodes(observe: (node: JSSStyleNode, present: boolean) => void): void {
    this.nodeObservers.add(observe)
    for (const node of this.nodes) observe(node, true)
  }

  /**
   * 比较两个节点的输出顺序。
   * @param left - 要定位的节点
   * @param right - 用来对照的节点
   * @returns 前者靠前时为负数，靠后时为正数，同一位置为 0
   */
  compareOrder(left: JSSStyleNode, right: JSSStyleNode): number {
    return this.order.get(left)! - this.order.get(right)!
  }

  /**
   * 监听原节点上的输入变化。改写字段时直接通知观察者，无需复制节点。
   * @param node - 要监听输入变化的节点
   * @example
   * this.track(node) // 改写输入时通知编译器
   */
  private track(node: JSSStyleNode): void {
    if (this.trackedNodes.has(node)) return
    this.trackedNodes.add(node)
    for (const field of [
      'key',
      'content',
      'compileRevision',
      'conditionPath',
      'aggregate',
    ] as const) {
      let input = node[field]
      Object.defineProperty(node, field, {
        enumerable: true,
        configurable: true,
        get: () => input,
        // 输入变化时更新记录并通知编译器
        set: value => {
          if (input === value) return
          input = value
          delete node.deferredReason
          this.notify(node)
        },
      })
    }
  }

  /**
   * 通知观察者节点是否仍在输出队列中。
   * @param node - 刚发生变化的节点
   */
  private notify(node: JSSStyleNode): void {
    for (const observe of this.nodeObservers)
      observe(node, this.hasOutput(node))
  }

  /**
   * 为一段新位置保留相邻顺序；数字间距耗尽时统一重编号，不影响任何声明身份。
   * @param nodes - 刚插入的一组节点
   * @param index - 这组节点的起始位置
   * @example
   * this.position(nodes, index) // 为新节点分配顺序
   */
  private position(nodes: JSSStyleNode[], index: number): void {
    const before =
      this.order.get(this.nodes[index - 1]) ??
      (this.order.get(this.nodes[index + nodes.length]) ?? 0) - 1
    const after =
      this.order.get(this.nodes[index + nodes.length]) ??
      before + nodes.length + 1
    const step = (after - before) / (nodes.length + 1)
    if (before + step === before || after - step === after) {
      this.nodes.forEach((node, order) => this.order.set(node, order))
    } else
      nodes.forEach((node, offset) =>
        this.order.set(node, before + step * (offset + 1)),
      )
  }

  /**
   * 当前全部内容完成后核对队列；任何新增或撤销仍由同一编译流程处理。
   * @returns 是否还需要继续编译
   */
  updateSettlement(): boolean {
    let changed = false
    for (const check of this.settlementChecks) {
      const updated = check()
      changed ||= updated
    }
    return changed
  }

  /**
   * 给同一来源的连续插入分配不同身份，无需知道调用角色。
   * @param owner - 生成新节点的来源
   * @returns 本次插入独有的标识
   */
  insertionIdentity(owner: JSSStyleNode): string {
    const index = this.insertionCounts.get(owner) ?? 0
    this.insertionCounts.set(owner, index + 1)
    return `${owner.identity}/insert/${index}`
  }

  /**
   * 记录存活来源，拒绝已撤销来源；仅退出输出的来源仍可登记。
   * 非源产物失去全部来源后移除。
   * @param owner - 贡献来源
   * @param node - 依赖这份来源的节点
   * @example
   * session.own(owner, node) // 登记产物的依赖来源
   */
  own(owner: JSSStyleNode, node: JSSStyleNode): void {
    assert(this.isAlive(owner), '不能登记已撤销来源的依赖。')
    if (owner === node) return
    let sources = this.owners.get(node)
    if (!sources) this.owners.set(node, (sources = new Set()))
    sources.add(owner)
    let products = this.products.get(owner)
    if (!products) this.products.set(owner, (products = new Set()))
    products.add(node)
  }

  /**
   * 只解除一条来源边，不撤销仍有其他来源的产物或原始声明。
   * @param owner - 退出的来源
   * @param node - 原来与来源关联的节点
   * @example
   * session.release(owner, node) // 解除这一个来源的依赖
   */
  release(owner: JSSStyleNode, node: JSSStyleNode): void {
    const products = this.products.get(owner)
    products?.delete(node)
    if (!products?.size) this.products.delete(owner)
    const sources = this.owners.get(node)
    if (!sources?.delete(owner)) return
    if (!sources.size) {
      this.owners.delete(node)
      if (!this.roots.has(node)) this.remove(node)
    }
  }

  /**
   * 展开入口不再输出，但它仍把祖先来源连接到产物。
   * @param node - 不再直接输出的节点
   */
  detach(node: JSSStyleNode): void {
    const index = this.nodes.indexOf(node)
    if (index < 0) return
    this.nodes.splice(index, 1)
    this.outputNodes.delete(node)
    this.notify(node)
    delete node.deferredReason
  }

  /**
   * 检查节点是否还有效。展开后即使不再输出，仍可作为来源。
   * @param node - 要查的节点
   * @returns 节点仍存活时为 true
   */
  isAlive(node: JSSStyleNode): boolean {
    return this.liveNodes.has(node)
  }

  /**
   * 检查节点是否还要输出。
   * @param node - 要查的节点
   * @returns 仍在输出队列中时为 true
   */
  hasOutput(node: JSSStyleNode): boolean {
    return this.outputNodes.has(node)
  }

  /**
   * 删除指定产物及失去全部存活来源的后继，保留共享消费者的依赖。
   * @param node - 要撤销的声明
   * @example
   * session.remove(node) // 一并移除失去所有来源的后继
   */
  remove(node: JSSStyleNode): void {
    if (!this.isAlive(node)) return
    const index = this.hasOutput(node) ? this.nodes.indexOf(node) : -1
    if (index >= 0) this.nodes.splice(index, 1)
    this.liveNodes.delete(node)
    this.outputNodes.delete(node)
    this.notify(node)
    for (const owner of this.owners.get(node) ?? []) {
      const products = this.products.get(owner)
      products?.delete(node)
      if (!products?.size) this.products.delete(owner)
    }
    this.owners.delete(node)
    this.roots.delete(node)
    delete node.deferredReason
    for (const cleanup of this.removalCallbacks.get(node) ?? []) cleanup()
    this.removalCallbacks.delete(node)
    this.releaseProducts(node)
  }

  /**
   * 断开已移除来源与产物的关联，只递归撤销失去全部来源的非根节点。
   * @param node - 已完成清理回调的来源
   * @example
   * this.releaseProducts(node) // 其他来源仍持有的产物继续存活
   */
  private releaseProducts(node: JSSStyleNode): void {
    const products = this.products.get(node)
    this.products.delete(node)
    for (const child of products ?? []) {
      const sources = this.owners.get(child)
      sources?.delete(node)
      if (!sources?.size && !this.roots.has(child)) this.remove(child)
    }
  }

  /**
   * 所有即时插入共用节点创建、来源登记和位置处理。
   * @param owner - 声明来源
   * @param identity - 区分同一来源的多次插入
   * @param path - 条件地址
   * @param key - 属性或规则键
   * @param content - 声明值
   * @param anchor - 参照节点（默认用来源）
   * @param position - 插入方向（默认在前）
   * @param productTag - 标识生成的产物
   * @param initialize - 新节点的初始化操作
   * @returns 新插入的样式节点
   * @example
   * session.insert(owner, identity, path, key, content) // 默认插到来源之前
   */
  insert(
    owner: JSSStyleNode,
    identity: string,
    path: ConditionPath,
    key: JSSKey | undefined,
    content: unknown,
    anchor = owner,
    position: 'before' | 'after' = 'before',
    productTag?: object,
    initialize?: (node: JSSStyleNode) => void,
  ): JSSStyleNode {
    const index = this.nodes.indexOf(anchor)
    assert(
      index >= 0 && this.isAlive(owner),
      '不能在已撤销或已脱离输出的节点位置生成内容。',
    )
    const node: JSSStyleNode = {
      identity,
      compileRevision: 0,
      conditionPath: {
        targetConditionPath: [...path.targetConditionPath],
        stateConditionPath: [...path.stateConditionPath],
      },
      key,
      content,
      productTag,
    }
    initialize?.(node)
    this.own(owner, node)
    this.append([node], index + (position === 'after' ? 1 : 0))
    return node
  }

  /**
   * 已展开的依赖节点也通过同一入口进入输出队列。
   * @param nodes - 待加入的节点
   * @param index - 起始位置（默认队尾）
   * @example
   * session.append(nodes) // 加到队尾
   */
  append(nodes: JSSStyleNode[], index = this.nodes.length): void {
    assert(
      this.nodes.length + nodes.length <= maximumStyleNodeCount,
      `AST 节点超过上限 ${maximumStyleNodeCount}，编译无法终止。`,
    )
    this.nodes.splice(index, 0, ...nodes)
    this.position(nodes, index)
    for (const node of nodes) {
      this.liveNodes.add(node)
      this.outputNodes.add(node)
      this.track(node)
      this.notify(node)
    }
  }

  /**
   * 将现存节点紧邻锚点放置，不改变地址或来源。
   * @param node - 要移动的节点
   * @param anchor - 参照节点
   * @param position - 放在锚点之前或之后
   * @example
   * session.move(node, anchor, 'after') // 紧跟锚点
   */
  move(
    node: JSSStyleNode,
    anchor: JSSStyleNode,
    position: 'before' | 'after',
  ): void {
    if (node === anchor || !this.hasOutput(node) || !this.hasOutput(anchor))
      return
    const previous = this.nodes.indexOf(node)
    if (
      previous ===
      this.nodes.indexOf(anchor) + (position === 'after' ? 1 : -1)
    )
      return
    this.nodes.splice(previous, 1)
    const index = this.nodes.indexOf(anchor) + (position === 'after' ? 1 : 0)
    this.nodes.splice(index, 0, node)
    this.position([node], index)
    this.notify(node)
  }

  /**
   * 登记节点撤销时执行的清理函数。
   * @param node - 跟踪的节点
   * @param cleanup - 撤销时执行
   */
  onRemove(node: JSSStyleNode, cleanup: () => void): void {
    let callbacks = this.removalCallbacks.get(node)
    if (!callbacks) this.removalCallbacks.set(node, (callbacks = new Set()))
    callbacks.add(cleanup)
  }
}

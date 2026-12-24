/**
 * 本次内容编译的节点角色与访问进度。
 *
 * 推进 Key 与 Content，交付已完成声明及子内容的解析结果。
 *
 * 将跨波进度和内容链访问留在同一责任内，供编排统一推进。
 */
import {
  assert,
  getOrInsert,
  isArray,
  isIndexNumber,
  isObjectLike,
  isString,
  isNumber,
  isUndefined,
} from '@edsolater/fnkit'
import {
  conditionAddressKey,
  outputConditionPath,
  type ConditionPath,
  type CSSConditionPath,
} from '../../condition'
import type { JSSKey } from '../../key'
import type { Rules } from '../../rule'
import {
  isJSSProducer,
  isJSSAtom,
  hasJSSContentOnFirstScanMethod,
  hasJSSContentOnCompileMethod,
  hasJSSContentOnScanMethod,
  hasJSSContentOutput,
  type JSSCompileContext,
  type JSSScanContext,
  type JSSValue,
} from '../../content'
import { DeclarationValues, expandAtom } from './atom'
import { atomSource, atomValue } from '../../atom'
import { isToken } from '../../token/core'
import { cssPreparation } from '../../token/css'
import {
  cssDefinition,
  prepareCSSDeclaration,
  isCSSDefinitionControl,
} from '../../token/declare'
import { prepareToken } from '../../token/compilation'
import type { ASTSession, RoleCompilationState } from '../ast-controller'
import type { ResourceCompilation } from './resource-compilation'
import type {
  JSSStyleNode,
  ASTController,
  ContentCompilationRecord,
  JSSContentNode,
} from '../contracts'

/**
 * 为当前输入建立未访问的角色；不含编译行为的 Key 可直接参与输出。
 * @param input - 当前声明输入
 * @param role - 键或值
 * @returns 对应角色的初始编译状态
 * @example
 * roleCompilationState(input, role) // 无需编译的键可直接使用
 */
const roleCompilationState = (
  input: unknown,
  role: JSSCompileContext['role'],
): RoleCompilationState => ({
  input,
  contents: new WeakMap(),
  visitedContents: new Set(),
  complete:
    role === 'declaration-key' &&
    !hasJSSContentOnCompileMethod(input) &&
    !hasJSSContentOnScanMethod(input) &&
    !isToken(input),
})

/** 本次编译允许调用 onCompile 的总次数。 */
interface CompileBudget {
  operations: number
  maximumOperations: number
}

/**
 * 沿替代链编译当前输入，记录各步结果。
 * 子步骤共用当次回调输入与递归约束。
 * @param input - 当前输入
 * @param context - 声明位置和角色
 * @param controller - 读写样式队列
 * @param session - 本次编译会话
 * @param wave - 当前编译轮次
 * @param state - 角色的访问进度
 * @param budget - 本次编译的操作次数上限与当前计数
 * @param activate - 按需启用依赖资源
 * @returns 本轮是否已完成这条内容链
 * @example
 * visitContent(input, context, controller, session, wave, state, budget, activate) // 还要等下一轮时为 false
 */
function visitContent(
  input: unknown,
  context: Omit<JSSScanContext, 'input'>,
  controller: ASTController,
  session: ASTSession,
  wave: number,
  state: RoleCompilationState,
  budget: CompileBudget,
  activate: (content: JSSValue) => void,
): boolean {
  const activeObjects = new Set<object>()
  return visit(input)

  /** 同一声明的生产器与 Atom 状态只在首次访问时求值。 */
  function values(): DeclarationValues {
    const origin = context.role === 'declaration-content' ? context.node.declarationGroup ?? state : state
    return getOrInsert(session.declarationValues, origin, () => new DeclarationValues(origin))
  }

  /**
   * 访问当前键或值，判断是否还要继续编译。
   * @param input - 原输入或依赖项
   * @param depth - 当前嵌套深度
   * @returns 当前输入是否已处理完
   * @example
   * visit(input, 0) // 从顶层输入开始访问
   */
  function visit(input: unknown, depth = 0): boolean {
    if (!session.hasOutput(context.node)) return true
    assert(depth <= 256, 'Content 编译嵌套超过上限 256，编译无法终止。')
    if (isUndefined(input) || isString(input) || isNumber(input)) return true
    assert(isObjectLike(input), '无效的 CSS 内容。')
    const atom = isJSSAtom(input) ? input : undefined
    const source = atom ? atomSource(atom) : input
    assert(!activeObjects.has(source), 'CSS 内容存在循环引用，无法生成 CSS。')
    activeObjects.add(source)
    state.visitedContents.add(input)
    try {
      let record = state.contents.get(input)
      if (!record) {
        const selected = context.node.atomBranch?.inputs.get(source)
        const content = atom && selected !== undefined ? atomValue(atom, selected) : input
        record = { content, notified: false }
        state.contents.set(input, record)
      }
      if (isJSSProducer(input)) {
        record.content = values().resolve(input)
        return visit(record.content, depth + 1)
      }
      if (hasJSSContentOnScanMethod(input)) {
        input.onScan({ ...context, input }, controller)
        if (!session.hasOutput(context.node)) return true
      }
      if (hasJSSContentOnFirstScanMethod(input)) activate(input)

      return hasJSSContentOnCompileMethod(input)
        ? compile(input, depth)
        : prepare(input, depth)
    } finally {
      activeObjects.delete(source)
    }
  }

  /**
   * 执行当前对象的一次编译并延续替代链；跨波复用进度，完成结果仍绑定原对象。
   * @param input - 要执行编译的对象
   * @param depth - 替代链深度
   * @returns 替代链是否已编译完
   * @example
   * compile(input, depth) // 沿替代链继续编译
   */
  function compile(
    input: JSSValue & Required<Pick<JSSValue, 'onCompile'>>,
    depth: number,
  ): boolean {
    const record = state.contents.get(input)!
    const earliestWave = input.compileWaveIndex ?? 0
    assert(isIndexNumber(earliestWave), 'compileWaveIndex 必须是非负整数。')
    if (!record?.notified && earliestWave > wave) {
      visitChildren(input, depth)
      return false
    }
    if (!record.notified) {
      let shared = session.objectCompilations.get(input)
      if (!shared) {
        shared = { content: input, notified: false }
        session.objectCompilations.set(input, shared)
      }
      if (!shared.notified) {
        budget.operations++
        assert(
          budget.operations <= budget.maximumOperations,
          `AST 编译操作超过上限 ${budget.maximumOperations}，编译无法终止。`,
        )
        const notification: JSSCompileContext = { ...context, input }
        record.notifyingContext = notification
        try {
          input.onCompile(notification, controller)
        } finally {
          delete record.notifyingContext
        }
        shared.content = record.content
        shared.notified = true
      }
      record.content = shared.content
      record.notified = true
      delete record.dependencies
    }
    if (!session.hasOutput(context.node)) return true
    return record.content === input
      ? prepare(input, depth)
      : visit(record.content, depth + 1)
  }

  /**
   * 在当前位置准备内部 CSS 操作；它不属于对象的 onCompile 生命周期。
   * @param input - 内部样式操作
   * @param depth - 当前访问深度
   * @returns 当前操作及其依赖是否准备好
   * @example
   * prepare(input, depth) // 在当前声明位置准备操作
   */
  function prepare(input: object, depth: number): boolean {
    const record = state.contents.get(input)!
    if (record.content !== input) return visit(record.content, depth + 1)
    const notification: JSSCompileContext = {
      ...context,
      input: input as JSSValue,
    }
    if (isJSSAtom(input)) {
      // Token 控制节点保留变量绑定。首个 Atom 展开实际输出后，其他操作数由各分支继续访问。
      const node = context.node
      const output = isCSSDefinitionControl(node) ? cssDefinition(node)!.baseNode! : node
      if (session.hasOutput(output)) expandAtom(input, output, state, values(), controller)
      return true
    }
    const operation = cssPreparation(input)
    if (operation && !record.notified) {
      const before = context.node.deferredReason
      record.notifyingContext = notification
      try {
        operation(notification, controller, value => values().resolve(value))
      } finally {
        delete record.notifyingContext
      }
      record.notified = before === context.node.deferredReason
      if (!record.notified) return false
    }
    const declaration = prepareCSSDeclaration(input, notification, controller)
    if (declaration !== input) record.content = declaration
    else if (isToken(input)) {
      const result = prepareToken(input, notification, controller)
      if (context.node.deferredReason) return false
      record.content = result
    }
    if (record.content !== input) return visit(record.content, depth + 1)
    return visitChildren(input, depth)
  }

  /**
   * 访问依赖并判断当前输出；无输出对象等待依赖完成后才从内容链消失。
   * @param input - 包含依赖的表达式
   * @param depth - 当前嵌套深度
   * @returns 所有子项是否都已处理完
   * @example
   * visitChildren(input, depth) // 所有依赖完成后再决定是否输出
   */
  function visitChildren(input: object, depth: number): boolean {
    const record = state.contents.get(input)!
    if (!('dependencies' in record)) {
      const dependencyValue =
        'dependencies' in input ? input.dependencies : undefined
      record.dependencies = isArray(dependencyValue)
        ? dependencyValue.slice()
        : undefined
    }
    const dependencies = record.dependencies
    let complete = true
    for (const child of dependencies ?? []) {
      const finished = visit(child, depth + 1)
      complete &&= finished
    }

    if (
      hasJSSContentOutput(input) ||
      hasJSSContentOnCompileMethod(input) ||
      hasJSSContentOnScanMethod(input) ||
      dependencies ||
      hasJSSContentOnFirstScanMethod(input)
    )
      return complete
    throw new Error('无效的 CSS 内容。')
  }
}

/**
 * 本次编译的节点角色进度；
 * 统一负责逐波访问、输入失效与当前队列的完成判断。
 */
export class NodeCompilation {
  private budget: CompileBudget = { operations: 0, maximumOperations: 100_000 }
  private pending = new Set<JSSStyleNode>()
  private visiting?: JSSStyleNode[]
  private current?: JSSStyleNode

  /**
   * 接收 AST 中新增或输入改变的位置；已完成且未改变的节点不进入下一波。
   * @param session - 当前样式队列
   * @param controller - 监听节点变化的控制器
   * @param sourceRules - 编译前的规则
   * @param resources - 按需规则和资源记录
   * @example
   * new NodeCompilation(session, controller, sourceRules, resources) // 开始跟踪队列变化
   */
  constructor(
    private session: ASTSession,
    private controller: ASTController,
    private sourceRules: Rules,
    private resources: ResourceCompilation,
  ) {
    // 节点退出时取消待处理任务，变化时重新排队
    controller.observeNodes((node, present) => {
      if (!present) {
        this.pending.delete(node)
        return
      }
      const state = session.compilations.get(node)
      if (
        state?.key.complete &&
        state.content.complete &&
        state.version === node.compileRevision &&
        state.address === conditionAddressKey(node.conditionPath) &&
        state.key.input === node.key &&
        state.content.input === node.content
      )
        return
      this.pending.add(node)
      // 已有位置在轮到前改变，仍按本波顺序访问；本波新增节点留到下一波。
      if (
        this.visiting &&
        this.current &&
        this.session.compilations.has(node) &&
        this.session.compareOrder(node, this.current) > 0 &&
        !this.visiting.includes(node)
      ) {
        const index = this.visiting.findIndex(
          item => this.session.compareOrder(item, node) > 0,
        )
        this.visiting.splice(index < 0 ? this.visiting.length : index, 0, node)
      }
    })
  }

  /**
   * 只访问本波受影响的位置；新增、改写及未完成的内容留给下一波。
   * @param compileWaveIndex - 本轮编译序号
   * @example
   * this.visit(0) // 处理首轮待编译的位置
   */
  visit(compileWaveIndex: number): void {
    this.visiting = [...this.pending].sort((left, right) =>
      this.session.compareOrder(left, right),
    )
    for (const node of this.visiting) {
      this.current = node
      this.pending.delete(node)
      if (!this.session.hasOutput(node)) continue
      this.visitNode(node, compileWaveIndex)
      this.invalidate(node)
      const state = this.session.compilations.get(node)!
      if (!state.key.complete || !state.content.complete) this.pending.add(node)
    }
    this.visiting = undefined
    this.current = undefined
  }

  /**
   * 检查本轮编译能否结束。如果剩余节点都已暂缓且无法继续，抛出首个等待原因。
   * @returns 全部完成时为 true，还有可推进的节点时为 false
   * @example
   * this.settle() // 队列清空时为 true
   */
  settle(): boolean {
    const pending = [...this.pending]
    const deferred = pending.find(node => node.deferredReason !== undefined)
    if (
      deferred &&
      !pending.some(
        // 新节点和未暂缓的节点都能推进下一轮编译。
        node =>
          !this.session.compilations.has(node) ||
          node.deferredReason === undefined,
      )
    )
      throw deferred.deferredReason
    return pending.length === 0
  }

  /**
   * 合并声明时，按需读取每条声明在原位置的编译结果。
   * @param node - 原始声明
   * @returns 当前节点的内容编译记录
   */
  compiledContents(
    node: JSSStyleNode,
  ): WeakMap<object, ContentCompilationRecord> {
    return this.session.compilations.get(node)!.content.contents
  }

  /**
   * 筛出已完成编译的声明，只输出样式内容和解析结果。
   * @param select - 筛选要输出的声明
   * @returns 可交给 CSS 输出的节点
   * @example
   * this.outputs(() => true) // 收集所有已完成的输出
   */
  outputs(select: (node: JSSStyleNode) => boolean): JSSContentNode[] {
    return this.session.nodes.flatMap(
    // 只保留编译完成且需要输出的声明
    node => {
      const state = this.session.compilations.get(node)
      if (
        !select(node) ||
        isCSSDefinitionControl(node) ||
        !state?.key.complete ||
        !state.content.complete
      )
        return []
      return [
        {
          conditionPath: outputConditionPath(node.conditionPath),
          key: node.key,
          content: node.content,
          compiledContents: state.content.contents,
        },
      ]
    })
  }

  /**
   * 键或值变了就重置对应的编译进度。版本或地址变了，两者都重置。
   * @param node - 输入已变化的节点
   * @example
   * this.invalidate(node) // 重置受影响的编译记录
   */
  private invalidate(node: JSSStyleNode): void {
    const state = this.session.compilations.get(node)
    if (!state) return
    let changed = false
    for (const name of ['key', 'content'] as const) {
      if (
        state.version !== node.compileRevision ||
        state.address !== conditionAddressKey(node.conditionPath) ||
        state[name].input !== node[name]
      ) {
        state[name] = roleCompilationState(
          node[name],
          name === 'key' ? 'declaration-key' : 'declaration-content',
        )
        changed = true
      }
    }
    state.version = node.compileRevision
    state.address = conditionAddressKey(node.conditionPath)
    if (changed) delete node.deferredReason
  }

  /**
   * 按 Key→Content 访问同一声明；Key 撤销节点时不再访问 Content。
   * @param node - 本次处理的声明
   * @param wave - 当前轮次
   * @example
   * this.visitNode(node, wave) // 先处理键，再处理值
   */
  private visitNode(node: JSSStyleNode, wave: number): void {
    delete node.deferredReason
    this.invalidate(node)
    const state = this.session.compilations.get(node) ?? {
      version: node.compileRevision,
      address: conditionAddressKey(node.conditionPath),
      key: roleCompilationState(node.key, 'declaration-key'),
      content: roleCompilationState(node.content, 'declaration-content'),
    }
    this.session.compilations.set(node, state)
    const activationPath = node.conditionPath
    for (const name of ['key', 'content'] as const) {
      if (!this.session.hasOutput(node)) return
      if (!state[name].complete)
        this.visitRole(node, name, state[name], wave, activationPath)
    }
  }

  /**
   * 编译当前属性名或内容，把替换结果记在原输入上。暂缓后继续处理未完成的部分，已调用的 onCompile 不再执行。
   * @param node - 当前声明
   * @param name - 要访问的角色名
   * @param state - 该角色的编译记录
   * @param wave - 当前轮次
   * @param activationPath - 激活依赖时沿用的条件路径
   * @example
   * this.visitRole(node, name, state, wave, activationPath) // 推进一个角色的编译
   */
  private visitRole(
    node: JSSStyleNode,
    name: 'key' | 'content',
    state: RoleCompilationState,
    wave: number,
    activationPath: ConditionPath,
  ): void {
    state.visitedContents.clear()
    const activatedContents = new Set<JSSValue>()
    const context: Omit<JSSScanContext, 'input'> = {
      root: this.sourceRules,
      node,
      session: this.session.identity,
      conditionPath: conditionPathSnapshot(node.conditionPath),
      key: node.key,
      content: node.content,
      role: name === 'key' ? 'declaration-key' : 'declaration-content',
    }
    /**
     * 为当前声明激活内容的按需 Rules，保留其条件地址与消费者关系。
     * @param content - 本次实际用到的内容
     * @example
     * activate(content) // 激活本次编译用到的内容
     */
    const activate = (content: JSSValue): void => {
      activatedContents.add(content)
      this.resources.activate(
        content,
        {
          root: this.sourceRules,
          conditionPath: conditionPathSnapshot(activationPath),
          key: node.key,
        },
        node,
      )
    }
    const complete = visitContent(
      context[name],
      context,
      this.controller,
      this.session,
      wave,
      state,
      this.budget,
      activate,
    )
    state.complete = complete && node.deferredReason === undefined
    state.input = context[name]
    this.resources.updateConsumer(node, name, activatedContents, state.complete)
  }
}

/**
 * 复制两条条件路径，避免回调改动原数组。
 * @param path - 当前的目标路径和状态路径
 * @returns 两个新数组，里面的条件对象仍与原来共用
 */
const conditionPathSnapshot = (path: ConditionPath): ConditionPath => ({
  targetConditionPath: [...path.targetConditionPath],
  stateConditionPath: [...path.stateConditionPath],
})

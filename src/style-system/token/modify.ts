/**
 * CSS 自定义属性的多步修改。
 *
 * 按声明顺序应用修改，在每个使用位置计算结果。撤销一步后，更新后续步骤。
 *
 * 操作材料不持有 AST 生命周期，修改链在编译会话中按声明归属连接。
 */
import { getOrInsert } from '@edsolater/fnkit'
import { conditionAddressKey, type ConditionPath } from '../condition'
import {
  createJSSContent,
  type JSSValue,
  type JSSCompileContext,
} from '../content'
import { keyPriority } from '../key'
import { cssRegistrationDeclarations } from './registration'
import { cssCustomProperty, type CSSCustomProperty } from './css'
import type { Token, TokenInput } from './core'
import { allocateVariableName } from '../custom-property-names'
import {
  automaticCSSDeclaration,
  consumeDeclaration,
  joinCSSPropertyValues,
  cssProductRoles,
  type CSSDefinition,
} from './declare'
import { cssOperation, type ASTController, type JSSStyleNode } from '../compiler'

/**
 * 按根据地的有效声明及书写顺序应用修改，维护消费链和撤销关系。
 * @param context - 修改的消费位置
 * @param controller - 读写样式队列
 * @param variable - 要修改的变量
 * @param apply - 根据前一阶段计算新值
 * @param id - 区分或复用修改步骤的标识
 * @example
 * compileCSSModification(context, controller, variable, apply, id) // 按声明顺序接入一次修改
 */
function compileCSSModification(
  context: JSSCompileContext,
  controller: ASTController,
  variable: CSSCustomProperty,
  apply: (current: JSSValue) => TokenInput,
  id?: string | symbol,
): void {
  cssProductRoles.set(context.node, 'control')
  const definition = consumeDeclaration(context, controller, variable)
  const old = steps.get(context.node)
  // 同址后写的显式声明是新的绑定，先前修改不能越过它；子条件修改仍由 CSS 匹配。
  if (
    definition.node.productTag !== automaticCSSDeclaration &&
    conditionAddressKey(context.conditionPath) ===
      conditionAddressKey(definition.path) &&
    controller.compareOrder(context.node, definition.node) < 0
  ) {
    if (old) removeModification(controller, old, context.node)
    return
  }
  const instance = ensureModifyInstance(controller, definition)
  if (old?.instance === instance && old.id === id) {
    const previous = old.members.get(context.node)
    const invalidated = previous &&
      (previous.input !== context.input || previous.revision !== context.node.compileRevision)
    if (invalidated) {
      previous.input = context.input
      previous.revision = context.node.compileRevision
      previous.output = apply(old.currentExpression)
      previous.selection.content = candidateSelection(
        old,
        previous.gate,
        previous.output,
      )
    }
    refreshSteps(controller, instance, invalidated ? old : undefined)
    return
  }
  if (old) removeModification(controller, old, context.node)
  if (!instance.steps.length) initializeModification(controller, instance)
  addCandidate(context, controller, instance, apply, id)
}

/**
 * 首次修改时给基础值分配内部名称，发布对外结果并注册基础属性。
 * @param controller - 编译控制器
 * @param instance - 尚无步骤的修改链
 * @example
 * initializeModification(controller, instance) // 后续步骤可引用未修改的基础值
 */
function initializeModification(controller: ASTController, instance: CSSModificationInstance) {
  instance.definition.getBaseName = () =>
    internalVariableName(instance, 'base')
  instance.definition.baseNode!.compileRevision++
  publishResult(controller, instance, instance.definition.node)
  const alias = instance.results.get(
    conditionAddressKey(instance.definition.node.conditionPath),
  )!.alias!
  registerInternalVariable(
    controller,
    instance,
    () => instance.definition.getBaseName(),
    alias,
  )
}

/**
 * 将新候选接入指定步骤，更新消费者，并在声明移除时撤销候选。
 * @param context - 新候选的声明位置
 * @param controller - 编译控制器
 * @param instance - 当前变量的修改链
 * @param apply - 根据前一阶段计算候选值
 * @param id - 同一步骤共享的标识
 * @example
 * addCandidate(context, controller, instance, apply) // 未指定标识时追加一步
 */
function addCandidate(
  context: JSSCompileContext,
  controller: ASTController,
  instance: CSSModificationInstance,
  apply: (current: JSSValue) => TokenInput,
  id?: string | symbol,
): void {
  const step =
    instance.steps.find(step => id !== undefined && step.id === id) ??
    createStep(context, controller, instance, id)
  const output = apply(step.currentExpression)
  const role = `${step.role}/candidate/${++step.count}`
  /**
   * 读取控制本候选是否生效的变量名。
   * @returns 不含 -- 前缀的内部名称
   */
  const gate = () => internalVariableName(instance, role)
  const selection = controller.insert(
    { before: context.node, conditionPath: context.conditionPath },
    [undefined, candidateSelection(step, gate, output)],
    { owner: context.node, identity: 'modification' },
  )
  step.members.set(context.node, {
    gate,
    output,
    selection,
    input: context.input,
    revision: context.node.compileRevision,
  })
  steps.set(context.node, step)
  publishResult(controller, instance, context.node)
  refreshSteps(controller, instance, step)
  for (const consumer of instance.definition.consumers ?? [])
    publishResult(controller, instance, consumer)
  // 撤销节点时移除它对应的修改步骤
  controller.onRemove(context.node, () => {
    const current = steps.get(context.node)
    if (current) removeModification(controller, current, context.node)
  })
}

/** 一个消费地址的本地结果链；同址消费者共享，条件与继承交给 CSS。 */
interface CSSPropertyResult {
  path: ConditionPath
  members: Set<JSSStyleNode>
  alias?: JSSStyleNode
}
/** 一步修改的候选规则及 CSS 选择门；共享 ID 由原选择器层叠决定候选。 */
interface CSSModificationStep {
  instance: CSSModificationInstance
  role: string
  name: string
  identityName: string
  presenceName?: string
  anchor: JSSStyleNode
  fallback: JSSStyleNode
  members: Map<
    JSSStyleNode,
    {
      /**
       * 读取生效条件。
       * @returns 用于限制样式生效的条件文本
       */
      gate: () => string
      output: TokenInput
      selection: JSSStyleNode
      input: unknown
      revision: number
    }
  >
  currentExpression: JSSValue
  count: number
  id?: string | symbol
}
/** 仅已启用修改的声明拥有步骤实例。 */
interface CSSModificationInstance {
  definition: CSSDefinition
  count: number
  steps: CSSModificationStep[]
  results: Map<string, CSSPropertyResult>
}
/** 声明和节点本身属于单次 AST，不再套第二层会话身份。 */
const instances = new WeakMap<CSSDefinition, CSSModificationInstance>()
const steps = new WeakMap<JSSStyleNode, CSSModificationStep>()
/** 同一 Token 按定义地址和用途复用内部名称。 */
const internalNames = new WeakMap<Token, Map<string, string>>()

/**
 * 为同一 Token 根据地的内部角色分配稳定名称，不跨编译保存 AST 或资源。
 * @param instance - 本次编译的修改记录
 * @param role - 区分各内部变量的用途
 * @returns 当前定义下可复用的内部名称
 * @example
 * internalVariableName(instance, role) // 同一角色在本次编译内复用名称
 */
function internalVariableName(
  instance: CSSModificationInstance,
  role: string,
): string {
  const token = instance.definition.variable!.token
  let names = internalNames.get(token)
  if (!names) internalNames.set(token, (names = new Map()))
  const key = `${conditionAddressKey(instance.definition.path)}/${role}`
  const name =
    names.get(key) ??
    allocateVariableName({
      prefixName: `${token.name}-${role.replaceAll('/', '-')}`,
    })
  names.set(key, name)
  return name
}

/**
 * 首次修改时建立记录。基础声明撤销后清理对应的修改链，再由引用方查找新声明。
 * @param controller - 监听声明撤销的控制器
 * @param definition - 被修改的变量定义
 * @returns 当前定义共用的修改记录
 * @example
 * ensureModifyInstance(controller, definition) // 首次修改才创建记录
 */
function ensureModifyInstance(
  controller: ASTController,
  definition: CSSDefinition,
): CSSModificationInstance {
  const existing = instances.get(definition)
  if (existing) return existing
  const instance: CSSModificationInstance = {
    definition,
    count: 0,
    steps: [],
    results: new Map(),
  }
  instances.set(definition, instance)
  definition.onConsume = (node, active) =>
    active
      ? publishResult(controller, instance, node)
      : releaseResult(controller, instance, node)
  // 基础声明撤销时清理关联产物
  controller.onRemove(definition.baseNode!, () => {
    for (const product of controller.search({ productTag: instance }))
      controller.remove(product)
    for (const step of instance.steps) {
      controller.remove(step.fallback)
      for (const [node, candidate] of step.members) {
        controller.remove(candidate.selection)
        node.compileRevision++
      }
    }
  })
  return instance
}

/**
 * 输出当前步骤的候选选择声明；空 token 关闭候选，
 * initial 使 var() 使用对应表达式。
 * @param step - 当前修改阶段
 * @param selected - 选中的候选项
 * @returns 控制本阶段候选项的 CSS 文本
 */
const selectionText = (
  step: CSSModificationStep,
  selected = step.identityName,
): string =>
  [
    step.identityName,
    ...[...step.members.values()].map(member => member.gate()),
  ]
    .map(name => `--${name}: ${name === selected ? 'initial' : ''};`)
    .join('\n') + (step.presenceName ? `\n--${step.presenceName}: ;` : '')

/**
 * 生成候选选择声明，候选值没有输出时略过。
 * @param step - 所属修改阶段
 * @param gate - 读取候选项的开关变量名
 * @param output - 用于判断候选是否有输出的表达式
 * @returns 根据选择条件切换的样式表达式
 */
const candidateSelection = (
  step: CSSModificationStep,
  gate: () => string,
  output: TokenInput,
): JSSValue =>
  createJSSContent(
    resolve =>
      resolve(output) === undefined ? undefined : selectionText(step, gate()),
    [output],
  )
/**
 * 建立引用前序结果的新修改阶段，未命中时沿用前序值。
 * @param context - 本次修改的声明位置
 * @param controller - 管理生成节点
 * @param instance - 当前定义的修改记录
 * @param id - 区分或共享步骤的标识
 * @returns 接在原有链上的新阶段
 * @example
 * createStep(context, controller, instance, id) // 未命中时沿用上一步结果
 */
function createStep(
  context: JSSCompileContext,
  controller: ASTController,
  instance: CSSModificationInstance,
  id?: string | symbol,
): CSSModificationStep {
  const role = `step/${++instance.count}`
  const currentExpression = createJSSContent(
  // 读取当前步骤之前的阶段值
  () => {
    const index = instance.steps.indexOf(step)
    return stageReference(instance, instance.steps[index - 1]?.name)
  })
  const fallback = controller.insert(
    {
      before: context.node,
      conditionPath: instance.definition.node.conditionPath,
    },
    [undefined, createJSSContent(() => selectionText(step))],
    { owner: instance.definition.node, identity: `${role}/default` },
  )
  const step: CSSModificationStep = {
    instance,
    role,
    get name() {
      return internalVariableName(instance, role)
    },
    get identityName() {
      return internalVariableName(instance, `${role}/identity`)
    },
    /**
     * 标记当前阶段是否存在的变量名。
     * @returns 禁止继承时使用的名称，其他情况为 undefined
     */
    get presenceName() {
      return instance.definition.variable!.registration?.inherits === false
        ? internalVariableName(instance, `${role}/present`)
        : undefined
    },
    anchor: context.node,
    fallback,
    currentExpression,
    members: new Map(),
    count: 0,
    id,
  }
  registerInternalVariable(controller, instance, () => step.name, fallback)
  if (step.presenceName)
    registerInternalVariable(
      controller,
      instance,
      () => step.presenceName!,
      fallback,
      { syntax: '*', inherits: false },
    )
  instance.steps.push(step)
  return step
}
/**
 * 为当前消费地址发布共享结果链，公开赋值与其他声明统一进入 Join 的等级选择。
 * @param controller - 登记结果节点
 * @param instance - 当前变量的修改链
 * @param member - 使用这份结果的声明
 * @example
 * publishResult(controller, instance, member) // 同址消费者共用结果
 */
function publishResult(
  controller: ASTController,
  instance: CSSModificationInstance,
  member: JSSStyleNode,
): void {
  const address = conditionAddressKey(member.conditionPath)
  const existing = instance.results.has(address)
  const result = getOrInsert(instance.results, address, () => ({
    path: member.conditionPath,
    members: new Set<JSSStyleNode>(),
  }))
  result.members.add(member)
  if (
    !result.alias &&
    (instance.definition.getBaseName() !==
      instance.definition.variable!.key.toCSSString().slice(2) ||
      instance.steps.length)
  ) {
    result.alias = controller.insert(
      { before: member, conditionPath: result.path },
      [
        {
          // 输出当前变量名，跟随目标名称的变化
          toCSSString: () => instance.definition.variable!.key.toCSSString(),
          priority: keyPriority(instance.definition.node.key),
          join: joinCSSPropertyValues,
        },
        createJSSContent(() =>
          stageReference(instance, instance.steps.at(-1)?.name),
        ),
      ],
      {
        owner: instance.definition.node,
        identity: `result/${address}`,
        productTag: instance,
        initialize: node => {
          cssProductRoles.set(node, 'result')
        },
      },
    )
  }
  if (!existing)
    for (const step of instance.steps) publishStep(controller, step, result)
}
/**
 * 生成当前步骤的 CSS 引用。变量禁止继承且本地没设置时，回退到基础值。
 * @param instance - 变量定义和修改链
 * @param name - 要读取的阶段名
 * @returns 对当前阶段的 CSS 引用
 */
function stageReference(
  instance: CSSModificationInstance,
  name = instance.definition.getBaseName(),
): string {
  const fallback =
    name !== instance.definition.getBaseName() &&
    instance.definition.variable!.registration?.inherits === false
      ? `, var(--${instance.definition.getBaseName()})`
      : ''
  return `var(--${name}${fallback})`
}
/**
 * 在消费地址发布当前步骤表达式；祖先传递候选选择，
 * 局部覆盖的依赖在当地重新计算。
 * @param controller - 写入阶段声明
 * @param step - 本次修改步骤
 * @param result - 消费地址的结果记录
 * @example
 * publishStep(controller, step, result) // 在消费位置写入本步表达式
 */
function publishStep(
  controller: ASTController,
  step: CSSModificationStep,
  result: CSSPropertyResult,
): void {
  const key = {
    /**
     * 为这一步的结果生成 CSS 属性名。
     * @returns 步骤名称加上 -- 前缀
     */
    toCSSString: () => `--${step.name}`,
    join: joinCSSPropertyValues,
  }
  for (const old of controller.search({
    key,
    conditionPath: result.path,
    productTag: step.instance,
  }))
    controller.remove(old)
  const expression = createJSSContent(
    // 按条件组合各个阶段的回退表达式
    resolve => {
      const branches = [
        `var(--${step.identityName}, ${resolve(step.currentExpression)})`,
      ]
      for (const member of step.members.values()) {
        const output = resolve(member.output)
        if (output !== undefined)
          branches.push(`var(--${member.gate()}, ${output})`)
      }
      const presence = step.presenceName ? `var(--${step.presenceName}) ` : ''
      return presence + branches.join(' ')
    },
    [
      step.currentExpression,
      ...[...step.members.values()].map(member => member.output),
    ],
  )
  const anchor = result.alias ?? [...result.members][0]
  controller.insert(
    { before: anchor, conditionPath: result.path },
    [key, expression],
    {
      owner: result.alias ?? step.instance.definition.node,
      identity: `${step.name}/result`,
      productTag: step.instance,
      initialize: node => {
        cssProductRoles.set(node, 'result')
      },
    },
  )
}
/**
 * 按样式书写顺序更新修改链；已有引用随步骤顺序变化，新候选更新自身阶段输出。
 * @param controller - 控制声明顺序
 * @param instance - 要更新的修改链
 * @param changed - 发生变化的步骤
 * @example
 * refreshSteps(controller, instance, changed) // 后续步骤改用最新的前序结果
 */
function refreshSteps(
  controller: ASTController,
  instance: CSSModificationInstance,
  changed?: CSSModificationStep,
): void {
  if (!controller.nodes().includes(instance.definition.node)) return
  const nodes = controller.search({ key: instance.definition.variable!.key })
  for (const step of instance.steps)
    step.anchor = nodes.find(node => step.members.has(node)) ?? step.anchor
  instance.steps.sort(
    (left, right) => nodes.indexOf(left.anchor) - nodes.indexOf(right.anchor),
  )
  for (const step of instance.steps) {
    for (const [member, candidate] of step.members)
      controller.move(candidate.selection, { before: member })
    controller.move(step.fallback, {
      before: step.members.get(step.anchor)!.selection,
    })
    if (changed === step)
      for (const result of instance.results.values()) publishStep(controller, step, result)
  }
  for (const result of instance.results.values()) {
    if (!result.alias)
      publishResult(controller, instance, [...result.members][0])
  }
}
/**
 * 撤销当前消费者；同址还有消费者时保留结果，否则撤销该地址的阶段及依赖。
 * @param controller - 撤销不再使用的节点
 * @param instance - 当前修改链
 * @param member - 退出的消费者
 * @example
 * releaseResult(controller, instance, member) // 同址仍有消费者时保留结果
 */
function releaseResult(
  controller: ASTController,
  instance: CSSModificationInstance,
  member: JSSStyleNode,
): void {
  const address = conditionAddressKey(member.conditionPath)
  const result = instance.results.get(address)
  if (!result) return
  result.members.delete(member)
  if (result.members.size) return
  if (result.alias) controller.remove(result.alias)
  for (const output of controller.search({
    conditionPath: result.path,
    productTag: instance,
  }))
    controller.remove(output)
  instance.results.delete(address)
}
/**
 * 撤销一次修改并更新后续结果；阶段没有候选时同时撤销它的选择声明和注册资源。
 * @param controller - 删除旧声明并更新后续引用
 * @param step - 本次修改所在阶段
 * @param node - 退出的修改声明
 * @example
 * removeModification(controller, step, node) // 移除最后一个候选时清理选择声明
 */
function removeModification(
  controller: ASTController,
  step: CSSModificationStep,
  node: JSSStyleNode,
): void {
  const candidate = step.members.get(node)
  step.members.delete(node)
  steps.delete(node)
  if (candidate) controller.remove(candidate.selection)
  releaseResult(controller, step.instance, node)
  if (!step.members.size) {
    step.instance.steps.splice(step.instance.steps.indexOf(step), 1)
    for (const output of controller.search({
      key: `--${step.name}`,
      productTag: step.instance,
    }))
      controller.remove(output)
    controller.remove(step.fallback)
  }
  if (step.instance.steps.length) refreshSteps(controller, step.instance, step)
  else {
    for (const result of step.instance.results.values())
      if (result.alias) {
        controller.remove(result.alias)
        delete result.alias
      }
    step.instance.definition.getBaseName = () =>
      step.instance.definition.variable!.key.toCSSString().slice(2)
  }
}
/**
 * 将公开 CSS 自定义属性的 @property 约束应用到修改用的内部变量；
 * 未配置时不生成注册。
 * @param controller - 登记内部属性
 * @param instance - 当前变量的修改记录
 * @param name - 读取内部变量名
 * @param owner - 持有注册声明的节点
 * @param registration - 语法、继承和初始值设置
 * @example
 * registerInternalVariable(controller, instance, name, owner, registration) // 内部变量沿用指定的属性约束
 */
function registerInternalVariable(
  controller: ASTController,
  instance: CSSModificationInstance,
  name: () => string,
  owner: JSSStyleNode,
  registration = instance.definition.variable!.registration,
): void {
  if (!registration) return
  const path: ConditionPath = {
    targetConditionPath: [
      {
        get header() {
          return `@property --${name()}`
        },
      },
    ],
  }
  const provenance = { owner }
  const position = { before: instance.definition.node, conditionPath: path }
  // 按顺序插入属性注册声明
  cssRegistrationDeclarations(registration).forEach(([key, content]) =>
    controller.insert(position, [key, content], {
      ...provenance,
      identity: `${name()}/${key === 'initial-value' ? 'initial' : key}`,
    }),
  )
}

/**
 * 将修改配方绑定到目标 Token，等编译器访问声明时再接入修改链。
 * @param target - 变量目标
 * @param apply - 根据前一步的结果计算新值
 * @param id - 同一修改步骤的可选标识
 * @returns 可直接登记的修改声明
 */
export function modifyToken(target: Token, apply: (current: JSSValue) => TokenInput, id?: string | symbol): [Token, JSSValue] {
  const content = cssOperation((context, controller) =>
    compileCSSModification(context, controller, cssCustomProperty(target), apply, id))
  return [target, Object.assign(content, { kind: 'css-modification' })]
}

/** 在消费声明上展开 Atom。算式中的同一 Atom 在一个分支内只选值一次。 */
import { assert } from '@edsolater/fnkit'
import { atomSource, atomValue, type JSSAtom } from '../../atom'
import type { ConditionPath } from '../../condition'
import { isJSSContent, isJSSProducer, type ContentView, type JSSValuable } from '../../content'
import { cssDefinition, cssProductRoles } from '../../token/declare'
import { isOmittableState, stateCondition, stateOmissionSuffix, type StateCondition } from '../../state-condition'
import type { RoleCompilationState } from '../ast-controller'
import type { ASTController, JSSStyleNode } from '../contracts'

/** 同一声明的各分支按对象身份共享求值结果。 */
export class DeclarationValues {
  constructor(readonly origin: object) {}

  /** 缓存每一层生产器的原始结果，包括明确返回的 undefined。 */
  private producers = new WeakMap<() => JSSValuable, JSSValuable>()
  /** 每个 Atom 各自计算状态，允许多个 Atom 使用同一回调。 */
  private states = new WeakMap<JSSAtom, {
    variants: Map<StateCondition, JSSValuable>
    excluded: string[]
  }>()

  /**
   * 用默认值计算各状态，按原顺序保留结果供同一声明的分支复用。
   * @param atom - 当前条件值
   * @returns 各状态的值与需要排除的选择器
   * @example
   * values.resolveStates(atom(2, { hover: 3 })) // 悬停时取 3
   */
  resolveStates(atom: JSSAtom) {
    const existing = this.states.get(atom)
    if (existing) return existing
    const variants = new Map<StateCondition, JSSValuable>()
    const excluded: string[] = []
    let base = atom.default
    for (const [selector, rule] of atom.state ?? []) {
      let value: JSSValuable
      if (isJSSContent(rule)) value = rule
      else if (typeof rule === 'function') {
        base = this.resolve(base)
        value = this.resolve(rule(base))
      } else value = rule
      if (value === undefined) continue
      if (value === 'omit') {
        assert(isOmittableState(selector), 'Atom 的 omit 状态必须使用同一主体的选择器。')
        excluded.push(selector.header)
      } else variants.set(selector, value)
    }
    const states = { variants, excluded }
    this.states.set(atom, states)
    return states
  }

  /**
   * 沿生产器链读取声明、状态或序列项，遇到样式对象时保留其身份。
   * @param value - 当前输入
   * @returns 生产器求值后的基础内容
   * @example
   * this.resolve(() => () => '4px') // '4px'
   */
  resolve(value: JSSValuable): JSSValuable {
    let active: Set<object> | undefined
    while (isJSSProducer(value)) {
      active ??= new Set()
      assert(!active.has(value), 'CSS 内容存在循环引用，无法生成 CSS。')
      assert(active.size < 256, 'Content 编译嵌套超过上限 256，编译无法终止。')
      active.add(value)
      if (!this.producers.has(value)) this.producers.set(value, value())
      value = this.producers.get(value)
    }
    return value
  }
}

/** 同一分支只选一次状态，兄弟分支共享求值结果。 */
export interface AtomBranch {
  inputs: Map<object, JSSValuable>
  excludedStates: Set<string>
}

/**
 * 保留原节点作为来源，将默认值及状态值依次插入原位置。
 * 直接声明可以换成分支值，嵌套声明则保留外层表达式供编译器继续访问。
 * @param atom - 当前遇到的条件值
 * @param node - 使用该值的声明
 * @param state - 当前声明的编译进度
 * @param values - 同一声明共用的求值结果
 * @param controller - 当前编译的节点队列
 */
export function expandAtom(
  atom: JSSAtom,
  node: JSSStyleNode,
  state: RoleCompilationState,
  values: DeclarationValues,
  controller: ASTController,
): void {
  const role = cssProductRoles.get(node)
  const source = cssDefinition(node)?.baseNode === node
    ? (node.content as ContentView).content
    : node.content
  // 状态回调已由 Token 编译求值，分支直接消费该结果。
  const content = state.contents.get(source as object)?.content ?? source
  let path = node.conditionPath
  const original = atomSource(atom)
  assert(!node.atomBranch?.inputs.has(original), 'CSS 内容存在循环引用，无法生成 CSS。')
  const states = values.resolveStates(original)
  if (states.excluded.length)
    path = withCondition(stateCondition('&' + stateOmissionSuffix(states.excluded)))

  const excludedStates = new Set(node.atomBranch?.excludedStates)
  const variants = new Map<StateCondition, JSSValuable>()
  let needsDefault = true
  for (const [selector, value] of states.variants) {
    if (excludedStates.has(selector.header)) continue
    if (path.stateConditionPath.some(item => item.header === selector.header))
      needsDefault = false
    variants.set(selector, value)
  }

  // TODO: 同一表达式中，n 个各有一个独立状态的 Atom 组合时，最多会展开出 2^n 条 CSS 声明。
  // 若实际样式因此明显膨胀，可评估由编译器将部分 Atom 提升为 Token。
  // 只有默认分支能确定这些状态全部未命中。其他分支仍可能同时命中。
  if (needsDefault) {
    const defaults = new Set(excludedStates)
    for (const selector of variants.keys()) defaults.add(selector.header)
    emit(path, atom.default, defaults)
  }
  for (const [selector, value] of variants) emit(withCondition(selector), value, excludedStates)
  controller.remove(node, { from: 'output' })

  /** 不同操作数各自参与层叠。合并同名条件会丢失其中一份选择器权重。 */
  function withCondition(selector: StateCondition): ConditionPath {
    return {
      targetConditionPath: path.targetConditionPath,
      stateConditionPath: [...path.stateConditionPath, selector],
    }
  }

  /** 分支延续来源关系，供队列撤销及后续编译使用。 */
  function emit(conditionPath: ConditionPath, value: JSSValuable, excludedStates: Set<string>): void {
    value = values.resolve(value)
    if (value === 'omit' || value === undefined) return
    assert(value !== original, 'CSS 内容存在循环引用，无法生成 CSS。')
    controller.insert(
      { before: node, conditionPath },
      [node.key, content === atom ? atomValue(atom, value) : content],
      {
        owner: node,
        initialize(branch) {
          if (role) cssProductRoles.set(branch, role)
          branch.declarationGroup = values.origin
          branch.atomBranch = {
            inputs: new Map(node.atomBranch?.inputs).set(original, value),
            excludedStates,
          }
        },
      },
    )
  }
}

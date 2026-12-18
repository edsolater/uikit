/**
 * 把可同时成立的组件状态接成节点属性和状态控制器。
 *
 * 保留外部状态的归属，提供响应式状态来源及附加属性。
 *
 * 组件可统一表达加载、禁用等状态，不必各自管理来源与节点映射。
 */
import {
  source,
  state,
  createState,
  val,
  type Source,
  type State,
} from '@/foundation'
import { untrack } from '@/foundation'
import type { ShadowProps } from '../../Piv/plugin/mergePivProps'
import { hasPropDeclaration } from '../../tools/propsDeclaration/shadowProps'

/** Status Props 中的每一个字段都是可以独立存在、也可以同时成立的状态来源。 */
export type StatusProps<StatusName extends string> = {
  [Name in StatusName]?: boolean
}

/** 本次解析中各候选的稳定 Source；持续反映当前状态，不是值快照。 */
export type StatusSources<StatusName extends string> = {
  [Name in StatusName]: Source<boolean | undefined>
}

/** 按候选原名直接读取状态，不添加前缀或改变大小写。 */
export type StatusController<StatusName extends string> = Record<
  StatusName,
  State<boolean>
> & {
  /**
   * 只修改创建时未由外部声明的状态。
   * @param status - 状态名
   * @param value - 是否启用该状态
   */
  setStatus(status: StatusName, value: boolean | undefined): void

  /**
   * 响应式判断一个状态当前是否成立。
   * @param status - 状态名
   * @returns 跟踪该状态是否生效的来源
   */
  hasStatus(status: StatusName): Source<boolean>
}

/** 状态解析结果；效果属性交给 Piv，状态来源与控制器供组件按需使用。 */
export type StatusPropsParseResult<StatusName extends string> = {
  /** effect 返回的附加声明与自动生成的 data-status，按该顺序交给 Piv。 */
  readonly effectResult: ShadowProps<any>[]
  readonly statusSources: StatusSources<StatusName>
  readonly controller: StatusController<StatusName>
}

/**
 * 按候选状态创建解析器，交付节点属性、持续响应的状态来源和内部控制入口。
 * 创建时只要声明过该状态，即使值为 undefined 或后来撤去声明，setStatus 也不会修改它。
 * 可选 effect 将状态映射为附加节点属性；自动 data-status 与其结果一起进入 effectResult。
 *
 * @example
 * const parseStatus = createStatusPropsParser({
 *   candidates: ['loading'],
 *   effect: ({ loading }) => ({ htmlProps: { 'aria-busy': loading } }),
 * })
 * const { effectResult, controller } = parseStatus({})
 * const element = <Piv shadowProps={effectResult} />
 * @param options - 状态候选及转换规则
 * @returns 读取状态并生成节点声明的函数
 */
export function createStatusPropsParser<
  const Candidates extends readonly string[],
>(options: {
  candidates: Candidates

  /**
   * 让组件为解析出的状态补充节点声明。
   * 接收本次解析的完整状态 Sources，返回一份 ShadowProps 或不返回。
   * 每次解析调用一次；它不是 Solid Effect，后续状态变化由同一批 Source 传递。
   * @param status - 按状态名读取各候选状态的来源
   * @returns 要补充的节点声明
   */
  effect?: (
    status: StatusSources<Candidates[number]>,
  ) => ShadowProps<any> | void
}): (
  props: Partial<StatusSources<Candidates[number]>>,
) => StatusPropsParseResult<Candidates[number]> {
  type StatusName = Candidates[number]

  /**
   * 为这次组件调用建立状态来源与控制器，并收集交给节点的属性。
   */
  return function parseStatusProps(
    props: Partial<StatusSources<StatusName>>,
  ): StatusPropsParseResult<StatusName> {
    // 固定初始外部归属，避免撤去声明后内部意外接管。
    const candidates: readonly StatusName[] = options.candidates
    const externalStatuses = new Set(
      untrack(() => candidates.filter(name => hasPropDeclaration(props, name))),
    )
    // 建立可控状态来源与布尔映射节点；内部写入不回写上游。
    // 每个候选状态都有同名字段，但 Object.fromEntries 的返回类型没保留这些键名。
    const statusStates = Object.fromEntries(
      candidates.map(
      // 跟踪每个候选状态的输入
      statusName => [
        statusName,
        createState(() => props[statusName]),
      ]),
    ) as Record<StatusName, State<boolean | undefined>>
    const statusSources: StatusSources<StatusName> = statusStates
    const statusViews = Object.fromEntries(
      candidates.map(
      // 将状态值转换为是否启用
      statusName => [
        statusName,
        source(statusStates[statusName], Boolean),
      ]),
    ) as Record<StatusName, State<boolean>>
    // 按创建时的声明决定哪些状态允许内部修改。
    const statusController: StatusController<StatusName> = {
      ...statusViews,
      // 只修改首轮未交给外部声明的状态，避免业务命令覆盖上游值
      setStatus(status, value) {
        if (externalStatuses.has(status)) return
        statusStates[status].set(value)
      },
      // 让调用方随时判断指定状态是否生效
      hasStatus(status) {
        return statusViews[status]
      },
    }

    // 首次计算同时领取各状态字段，后续按候选顺序更新 data-status。
    const statusAttribute = state(
    // 筛选生效状态并合并对应声明
    () => {
      const active = candidates.filter(name => val(statusSources[name]) === true)
      return active.length ? active.join(' ') : undefined
    })
    untrack(statusAttribute.accessor)

    const effectResult: ShadowProps<any>[] = []

    // 收集附加属性；自动状态属性后置，保证 data-status 由解析结果决定。
    const statusEffectResult = options.effect?.(statusSources)
    if (statusEffectResult) effectResult.push(statusEffectResult)
    effectResult.push({ htmlProps: { 'data-status': statusAttribute } })

    return {
      effectResult,
      statusSources,
      controller: statusController,
    }
  }
}

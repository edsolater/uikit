/** 创建 Condition，并表达目标、状态与 CSS 输出地址。 */
import type { StateCondition } from './state-condition'
import { assert, isString } from '@edsolater/fnkit'

/** 一层 CSS 地址；header 同时是身份和输出块头。 */
export interface Condition {
  /** CSS 块头。 */
  header: string
}

/**
 * 创建一层 CSS 条件。
 * @param header - 条件头，保留原文
 * @returns 可放入条件路径的对象
 */
export function condition(header: string): Condition {
  assert(isString(header), 'Condition 的 header 必须是字符串。')
  return { header }
}

/** 从根部逐层嵌套的目标地址。 */
export type TargetConditionPath = Condition[]

/** 状态条件并入后，供最终 CSS 使用的嵌套地址。 */
export type CSSConditionPath = Condition[]

/** 当前目标状态条件；不修改目标地址身份。 */
export type StateConditionPath = StateCondition[]

/** 样式节点的完整地址，由目标位置与主体状态组成。 */
export interface ConditionPath {
  targetConditionPath: TargetConditionPath
  stateConditionPath: StateConditionPath
}

/**
 * 将目标地址与主体状态按 CSS 嵌套顺序合成输出地址。
 * @param conditionPath - 目标路径和状态条件
 * @returns 可直接输出的嵌套条件
 */
export function outputConditionPath(
  conditionPath: ConditionPath,
): CSSConditionPath {
  return [
    ...conditionPath.targetConditionPath,
    ...conditionPath.stateConditionPath,
  ]
}

/**
 * 生成同一目标与规范化主体状态的输出地址标识。
 * @param path - 声明所在条件路径
 * @returns 规范化后的地址标识
 */
export function conditionAddressKey(path: ConditionPath): string {
  return JSON.stringify([
    path.targetConditionPath.map(item => item.header),
    path.stateConditionPath.map(state => state.header),
  ])
}

/** 路径片段可任意嵌套；数组只负责组合，不增加 CSS 地址层。 */
type ConditionInputItem = Condition | string | readonly ConditionInputItem[]

/** Condition 地址输入；仅顶层缺省表示当前位置。 */
export type ConditionInput = ConditionInputItem | undefined

/**
 * 把选择器整理成嵌套路径。单个类名里的冒号按字面处理，伪类要单独写一层。
 * @param input - 类名、选择器或显式条件
 * @returns 有序条件列表，无输入时为 undefined
 * @example
 * resolveConditionPath(['.Button', '&:hover']) // 两层，匹配悬停的按钮
 */
export function resolveConditionPath(
  input: ConditionInput,
): Condition[] | undefined {
  if (input === undefined) return undefined
  const path: Condition[] = []
  /**
   * 展开嵌套条件，按原顺序加入路径。
   * @param item - 单个条件或条件数组
   * @example
   * visit(item) // 嵌套项依次加入当前路径
   */
  const visit = (item: ConditionInputItem): void => {
    if (Array.isArray(item)) {
      // 用 for-of 遍历，数组空位也会读成 undefined，让入口校验报错。
      for (const child of item) visit(child)
    } else if (isString(item)) {
      // 单类地址的冒号属于类名；复合 CSS 与显式 Condition 原样保留。
      path.push(
        condition(
          /^\.[^\s.#[\]>+~,()]+$/.test(item)
            ? item.replaceAll(':', '\\:')
            : item,
        ),
      )
    } else path.push(item as Condition)
  }
  visit(input)
  return path
}

/**
 * 按声明次序接入状态条件，不改变目标地址或重排已有条件。
 * @param path - 已有条件地址
 * @param state - 新增的状态条件
 * @returns 同名条件原位替换，新条件加到末尾
 * @example
 * appendStateCondition(path, state) // 保留原目标地址
 */
export function appendStateCondition(
  path: ConditionPath,
  state: StateCondition,
): ConditionPath {
  return {
    targetConditionPath: [...path.targetConditionPath],
    stateConditionPath: [
      ...new Map(
        [...path.stateConditionPath, state].map(item => [item.header, item]),
      ).values(),
    ],
  }
}

/**
 * 创建媒体查询条件。
 * @param query - 查询表达式，不含 @media 前缀
 * @returns 带 @media 前缀的条件
 */
export function media(query: string): Condition {
  assert(isString(query), 'media 的查询必须是字符串。')
  return condition(`@media ${query}`)
}

/**
 * 定义 CSS 函数的外层规则。
 * @param signature - 函数名和参数，不含 @function 前缀
 * @returns 带 @function 前缀的条件
 */
export function functionDefinition(signature: string): Condition {
  assert(isString(signature), 'functionDefinition 的签名必须是字符串。')
  return condition(`@function ${signature}`)
}

/**
 * JSS 属性目标的定义与纯构造。
 *
 * 创建具有 CSS 原名和组合协议的 Key 对象。
 *
 * 让属性定义无需依赖全局名称解析或登记状态。
 */
import type { ContentView } from './content'
import type { TokenInput } from '@/style-system/token/core'

/** 样式属性键，规定如何输出属性名、展开缩写和合并同名声明。 */
export interface JSSKeyObject {
  /**
   * 输出 CSS 文本。
   * @returns 当前内容的 CSS 表示
   */
  toCSSString(): string
  /** 长属性按 CSS 方向排序，各输入长度对应每个方向的值下标。 */
  shorthand?: {
    longhands: readonly JSSKeyDefinition[]
    positions: readonly (readonly number[])[]
    /**
     * 判断原始值是否为可安全独立展开、再组成缩写的一项。
     * @param value - 待检查的单项值
     * @returns 可独立展开再合并时为真
     */
    isLiteral(value: unknown): boolean
  }
  /** 同完整地址的声明等级；普通 Key 省略时为最高档 999。 */
  priority?: number
  /**
   * 同 Target／State 地址、同属性名至少有两项声明时，
   * 按声明顺序组合内容贡献；省略 join 时默认生成逗号数组。
   *
   * 保留输入视图时，沿用其原声明位置的编译结果；
   * 改写 content 后，新内容在结果位置编译。
   * @param values - 按声明顺序排列的同级内容
   * @returns 合并后的属性值
   */
  join?: (values: ContentView[]) => TokenInput
}

/** 原生属性名称与可输出的自定义 Key。 */
export interface JSSKeyDefinition<
  K extends string = string,
> extends JSSKeyObject {
  name: K
}

/**
 * 创建属性 Key；name 是输出的 CSS 属性名，join 可改写重复声明的默认数组组合。
 * @example
 * const $stack = key('z-index', {
 *   join: values =>
 *     values.reduce((sum, item) => sum + Number(item.content), 0),
 * })
 * rules('.example', [[$stack, 2], [$stack, 3]])
 * compileCSS().includes('z-index: 5;') // true
 * @param name - 输出到 CSS 的属性名
 * @param options - 设置同一位置的同名声明怎么合并、缩写怎么展开
 * @returns 带指定合并方式的属性键
 */
export function key<K extends string>(
  name: K,
  options?: Pick<JSSKeyObject, 'join' | 'shorthand'>,
): JSSKeyDefinition<K> {
  const target: JSSKeyDefinition<K> = {
    name,
    toCSSString: () => name,
    ...options,
  }
  return target
}

/**
 * 定义依原生顺序赋值的双轴或四边缩写。
 * @example
 * directionalKey('gap', [key('row-gap'), key('column-gap')], isLiteralLength)
 * @param name - 缩写属性名
 * @param longhands - 按 CSS 顺序排列的长属性
 * @param isLiteral - 判断值能否独立赋给单侧
 * @returns 按方向展开的缩写键
 */
export function directionalKey<K extends string>(
  name: K,
  longhands:
    | readonly [JSSKeyDefinition, JSSKeyDefinition]
    | readonly [JSSKeyDefinition, JSSKeyDefinition, JSSKeyDefinition, JSSKeyDefinition],
  isLiteral: (value: unknown) => boolean,
): JSSKeyDefinition<K> {
  const positions = longhands.length === 2
    ? [[0, 0], [0, 1]]
    : [[0, 0, 0, 0], [0, 1, 0, 1], [0, 1, 2, 1], [0, 1, 2, 3]]
  return key(name, { shorthand: { longhands, positions, isLiteral } })
}

/**
 * 识别可直接独立赋值的常用长度和百分比字面量。
 * @param value - 候选长度
 * @param arg2 - 是否接受负值和百分比
 * @returns 能独立赋给一个方向时为 true
 */
export function isLiteralLength(
  value: unknown,
  { negative = false, percentage = true } = {},
): boolean {
  return value === 0 || (
    typeof value === 'string' &&
    (negative || !value.startsWith('-')) &&
    (percentage || !value.endsWith('%')) &&
    /^[+-]?(?:0|(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|%))$/i.test(value)
  )
}

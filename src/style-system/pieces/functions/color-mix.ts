/**
 * 混色的内容组织。
 *
 * 连接颜色与比例，延迟生成 oklab 混色文本。
 *
 * 保留依赖的编译结果，颜色和比例可随外界状态变化。
 */
import { isObject } from '@edsolater/fnkit'
import {
  contentDependencies,
  createJSSContent,
  isJSSContent,
  type JSSValue,
  type JSSContentResolver,
  type JSSValuable,
} from '../../content'
import { color, type ColorInput } from './color'

/** 一份参与混合的颜色；省略权重时采用 CSS 的默认比例。 */
export interface WeightedMixColor {
  color: ColorInput
  weight?: JSSValuable
}

/** 直接颜色、颜色与权重元组，或具名混色项。 */
export type MixColorInput = DirectMixColor | WeightedMixColor

type DirectMixColor = JSSValuable | [color: JSSValuable, weight: JSSValuable]

/**
 * 延迟生成 oklab 混色；比例换算为百分比。
 * @param colors - 各颜色及其可选权重
 * @returns 在 oklab 中混合的颜色表达式
 * @example
 * colorMix('red', 'blue') // 生成红蓝混色表达式
 */
export function colorMix(...colors: MixColorInput[]): JSSValue {
  if (!colors.some(isWeightedMixColor))
    return mixExpression(colors as DirectMixColor[])

  /**
   * 在编译时按各具名项的当前配置准备颜色和权重。
   * @returns 供依赖收集和 CSS 输出共用的混色值
   */
  const produce = () =>
    mixExpression(colors.map(
      // 把具名描述转换成可编译的颜色。省略权重时沿用 CSS 的默认比例。
      input => {
        if (!isWeightedMixColor(input)) return input
        const { color: inputColor, weight } = input
        const value = color(inputColor)
        return weight === undefined ? value : [value, weight]
      }))
  return createJSSContent(resolve => resolve(produce), [produce])
}

/**
 * 输出混色时读取直接颜色与权重，引用跟随最新元组。
 * @param items - 已展开为直接颜色或带权元组的输入
 * @returns 混色表达式
 */
function mixExpression(items: DirectMixColor[]): JSSValue {
  return createJSSContent(
    // 用解析后的颜色和权重生成 oklab 混色文本。缺少任一项时省略整条混色。
    resolve => {
      const parts = formatMixItems(items, resolve)
      return parts === undefined ? undefined : `color-mix(in oklab, ${parts})`
    }, () => contentDependencies(items))
}

/**
 * 判断混色项是否用对象指定颜色，权重可省略。
 * @param input - 单个混色项
 * @returns 含 color 字段且本身不是 JSS 内容时为 true
 */
function isWeightedMixColor(input: MixColorInput): input is WeightedMixColor {
  return isObject(input) && 'color' in input && !isJSSContent(input)
}

/**
 * 两种输入共用同一份混色输出；依赖缺失时不生成不完整颜色。
 * @param colors - 颜色和可选的权重
 * @param resolve - 读取颜色或权重的 CSS 值
 * @returns 格式化后的混色参数，依赖缺失时为 undefined
 * @example
 * formatMixItems(['red', 'blue'], resolve) // 生成两种颜色的参数列表
 */
function formatMixItems(
  colors: DirectMixColor[],
  resolve: JSSContentResolver,
): string | undefined {
  const parts = colors.map(
  // 解析颜色，按需附上混合权重
  input => {
    if (!Array.isArray(input)) return resolve(input)
    const color = resolve(input[0])
    const weight = resolve(input[1])
    if (color === undefined || weight === undefined) return undefined
    const percentage = Number.isFinite(Number(weight))
      ? `${Number(weight) * 100}%`
      : `calc(${weight} * 100%)`
    return `${color} ${percentage}`
  })
  return parts.some(part => part === undefined) ? undefined : parts.join(', ')
}

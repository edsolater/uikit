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
  type JSSContentResolver,
} from '../../content'
import { token, type Token, type TokenInput } from '../../token'
import { color, type ColorInput } from './color'

/** 一份参与混合的颜色；省略权重时采用 CSS 的默认比例。 */
export interface WeightedMixColor {
  color: ColorInput
  weight?: TokenInput
}

/** 直接颜色、颜色与权重元组，或具名混色项。 */
export type MixColorInput = DirectMixColor | WeightedMixColor

type DirectMixColor = TokenInput | [color: TokenInput, weight: TokenInput]

/**
 * 延迟生成 oklab 混色；比例换算为百分比。
 * @param colors - 各颜色及其可选权重
 * @returns 在 oklab 中混合的颜色 Token
 * @example
 * colorMix('red', 'blue') // 生成红蓝混色表达式
 */
export function colorMix(...colors: MixColorInput[]): Token<MixColorInput[]> {
  const result = token<MixColorInput[]>(colors, {
    dependencies: inputs =>
      isDirectMix(inputs) ? contentDependencies(inputs) : [produceItems],
    // 输出 oklab 混色表达式
    toCSSString: (inputs, resolve) => {
      const items = isDirectMix(inputs)
        ? formatMixItems(inputs, resolve)
        : resolve(produceItems)
      return items === undefined ? undefined : `color-mix(in oklab, ${items})`
    },
  })
  return result

  /**
   * 把颜色和权重组合成表达式，输出时再拼成混色参数。
   * @returns 包含颜色和权重依赖的样式表达式
   * @example
   * produceItems() // 生成混色参数表达式
   */
  function produceItems() {
    const items = result.default.map<DirectMixColor>(
    // 提取带权颜色并保留权重
    input => {
      if (!isWeightedMixColor(input)) return input
      const value = color(input.color)
      return input.weight === undefined ? value : [value, input.weight]
    })
    return createJSSContent(
      resolve => formatMixItems(items, resolve),
      contentDependencies(items),
    )
  }
}

/**
 * 判断混色项是否用对象指定颜色，权重可省略。
 * @param input - 单个混色项
 * @returns 含 color 字段且本身不是 JSS 内容时为 true
 */
function isWeightedMixColor(input: MixColorInput): input is WeightedMixColor {
  return isObject(input) && !isJSSContent(input) && 'color' in input
}

/**
 * 判断混色项能否直接交给格式化函数。
 * @param inputs - 准备混合的颜色
 * @returns 全是直接颜色或 [颜色, 权重] 时为 true
 */
function isDirectMix(inputs: MixColorInput[]): inputs is DirectMixColor[] {
  return !inputs.some(isWeightedMixColor)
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

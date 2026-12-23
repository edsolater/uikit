/**
 * 具名 OKLCH 通道的内容组织。
 *
 * 保留普通颜色的原始通道，或连接来源颜色与通道变化。
 *
 * 通道数据供 JS 调整，JSS 依赖供编译输出。
 */
import { createJSSContent, isJSSContent, type Expression, type JSSValue } from '../../content'
import type { Token, TokenOptions } from '../../token/core'
import {
  colorFromDescription,
  isColorDescription,
  oklchChannels,
  relativeColor,
  type ColorDescription,
  type OKLCHChanges,
} from './relative-color'

export { oklchChannels, type ColorDescription, type OKLCHChannelChange, type OKLCHChanges } from './relative-color'

/** 普通 OKLCH 颜色通道；透明度省略时为完全不透明。 */
export interface OKLCHChannels {
  lightness: JSSValue
  chroma: JSSValue
  hue: JSSValue
  alpha?: JSSValue
}

/**
 * 创建 OKLCH 颜色，未改动的通道沿用原值。
 *
 * 带 `base` 的对象是来源描述；不带 `base` 的普通通道对象直接定义新颜色。
 * 通道数值或 Token 表示设值，回调表示根据来源通道计算；`current` 是 CSS 表达式，
 * 应使用 `add`、`multiply` 等工具组合，不能当作 JS 数字直接运算。
 * 回调在编译消费时执行；来源和通道中的 Token 参与依赖解析，CSS 变量引用继续响应局部覆盖。
 *
 * 传名称或变量配置时创建 Token，省略配置则直接生成表达式。
 * @param description - 相对颜色的描述
 * @param options - 名称或颜色配置
 * @param channels - 各通道的值
 * @param source - 作为参照的颜色
 * @param changes - 要调整的通道
 * @returns 颜色表达式或可独立修改的变量
 *
 * @example
 * const base = 'oklch(0.6 0.12 250 / 0.5)'
 * const fixed = oklch({ base, alpha: 0.14 }) // 透明度设为 0.14
 * const relative = oklch({ base, alpha: current => multiply(current, 0.14) }) // 原透明度乘以 0.14，得到 0.07
 */
export function oklch(
  description: ColorDescription,
  options: string | TokenOptions<ColorDescription>,
): Token<ColorDescription>
export function oklch(description: ColorDescription): Expression
export function oklch(
  description: ColorDescription,
  options: string | TokenOptions<ColorDescription> | undefined,
): Token<ColorDescription> | Expression

/**
 * 用完整通道创建普通 OKLCH 颜色表达式。
 *
 * 明度、彩度和色相必填，透明度省略时为 1。通道接受直接值或 Token，
 * 此形式没有来源通道，因此不接收相对调整回调，也没有第二项配置参数。
 *
 * @example
 * const solid = oklch({ lightness: 0.6, chroma: 0.12, hue: 250 }) // 省略透明度，完全不透明
 */
export function oklch(channels: OKLCHChannels): Expression

/**
 * 用「来源、通道变化」两个参数创建相对 OKLCH 颜色表达式。
 *
 * 来源可以是颜色字符串、Token 或延迟提供颜色的函数；通道变化可混用设值和回调，
 * 省略的通道保留来源值。与来源描述形式不同，这里的第二项是通道内容，不是 Token 配置。
 * 也可直接传完整的 `l c h / alpha` 通道文本或输出这份内容的 Token。
 * 来源或显式提供的通道内容未解析时，不输出不完整颜色。
 *
 * @example
 * const translucent = oklch('royalblue', { alpha: 0.6 }) // 只改透明度
 */
export function oklch(
  source: JSSValue,
  changes: OKLCHChanges | JSSValue,
): Expression

// 区分来源描述、相对通道参数和完整通道参数。
export function oklch(
  source: OKLCHChannels | ColorDescription | JSSValue,
  changes?: OKLCHChanges | JSSValue | TokenOptions<ColorDescription>,
): Expression | Token {
  if (isColorDescription(source))
    return colorFromDescription(
      source,
      changes as string | TokenOptions<ColorDescription> | undefined,
    )

  if (arguments.length === 2) {
    const channels =
      typeof changes === 'object' && !isJSSContent(changes)
        ? oklchChannels(changes as OKLCHChanges)
        : changes
    return relativeColor(source as JSSValue, channels)
  }

  const input = source as OKLCHChannels
  return createJSSContent(
    resolve => {
      const { lightness, chroma, hue, alpha } = input
      const channels = [lightness, chroma, hue].map(resolve)
      const opacity = resolve(alpha)
      if (
        channels.some(channel => channel === undefined) ||
        (alpha !== undefined && opacity === undefined)
      )
        return undefined
      const alphaChannel = opacity === undefined || opacity === '1' ? '' : ` / ${opacity}`
      return `oklch(${channels.join(' ')}${alphaChannel})`
    },
    () => [input.lightness, input.chroma, input.hue, input.alpha],
  )
}

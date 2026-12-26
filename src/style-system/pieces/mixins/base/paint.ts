/** 设置前景色和背景色。 */
import type { Declarations } from '../../../rule'
import { color, type ColorInput } from '../../functions/color'
import { $backgroundColor, $color } from '../../../key-registry'

/** 前景与背景可独立着色。 */
export interface PaintOptions {
  /** 前景色，供文字和使用 currentColor 的图标等内容使用。 */
  fg?: ColorInput
  /** 背景色，位于背景图层下方。 */
  bg?: ColorInput
}

/**
 * 控制前景色和背景色。颜色的 alpha 只影响该颜色，整体淡化交给 elevation。
 *
 * 默认排第 7 位。写在 elevation 之后。先读出整个对象的层次，再看前景与背景各用什么颜色。
 * @param options - 分别指定 fg 和 bg，省略的颜色沿用已有样式
 * @returns 所选的前景色和背景色声明
 * @example
 * rules('.Note', paint({ fg: '#222', bg: '#fff8' })) // 深色文字，半透明白底
 */
export const paint = (options: PaintOptions = {}): Declarations => [
  [$color, color(options.fg)],
  [$backgroundColor, color(options.bg)],
]

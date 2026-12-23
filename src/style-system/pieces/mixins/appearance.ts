/** 颜色与层级 Mixin。 */
import type { Declarations } from '../../rule'
import type { JSSValuable } from '../../content'
import { color, type ColorInput } from '../functions/color'
import { joinTokens } from '../token-factory/list'
import {
  $backgroundColor,
  $color,
  $boxShadow,
} from '@/style-system/key-registry'

/** 内容色与背景颜色配置。 */
export interface ColorMixinOptions {
  content?: ColorInput
  background?: ColorInput
}

/**
 * 生成主体颜色声明。
 * @param options - 背景和前景等配色选项
 * @returns 主体的着色声明
 */
export const paint = (options: ColorMixinOptions = {}): Declarations => [
  [$color, options.content === undefined ? undefined : color(options.content)],
  [
    $backgroundColor,
    options.background === undefined ? undefined : color(options.background),
  ],
]

/**
 * 生成盒子阴影声明。
 * @param level - 一层阴影或按顺序叠加的多层阴影
 * @returns 设置 box-shadow 的声明列表
 */
export const elevation = (level?: JSSValuable | JSSValuable[]): Declarations => [
  [$boxShadow, Array.isArray(level) ? joinTokens(level) : level],
]

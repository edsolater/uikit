/** 主体尺寸与边界 Mixin。 */
import type { Declarations } from '../../rule'
import type { JSSValuable } from '../../content'
import { joinTokens } from '../token-factory/list'
import {
  $minHeight,
  $border,
  $borderColor,
  $borderRadius,
  $cornerShape,
  $outlineColor,
  $outlineOffset,
  $outlineStyle,
  $outlineWidth,
} from '@/style-system/key-registry'

/** 盒子尺寸配置。 */
export interface SizeMixinOptions {
  minHeight?: JSSValuable
}

/**
 * 生成最小高度声明。
 * @param options - 用 minHeight 指定高度下限
 * @returns 设置 min-height 的声明列表
 */
export const size = (options: SizeMixinOptions = {}): Declarations => [
  [$minHeight, options.minHeight],
]

/** 空间边界配置。 */
export interface BoundaryMixinOptions {
  border?: JSSValuable | JSSValuable[]
  borderColor?: JSSValuable
  radius?: JSSValuable
  cornerShape?: JSSValuable
  outline?: {
    width?: JSSValuable
    style?: JSSValuable
    color?: JSSValuable
    offset?: JSSValuable
  }
}

/**
 * 生成空间边界声明。
 * @param options - 边框、圆角和轮廓
 * @returns 空间边界的样式声明
 * @example
 * boundary({ radius: '4px' }) // 圆角为 4px
 */
export const boundary = (options: BoundaryMixinOptions = {}): Declarations => [
  [
    $border,
    Array.isArray(options.border)
      ? joinTokens(options.border, 'in-sequence')
      : options.border,
  ],
  [$borderColor, options.borderColor],
  [$borderRadius, options.radius],
  [$cornerShape, options.cornerShape],
  [$outlineWidth, options.outline?.width],
  [$outlineStyle, options.outline?.style],
  [$outlineColor, options.outline?.color],
  [$outlineOffset, options.outline?.offset],
]

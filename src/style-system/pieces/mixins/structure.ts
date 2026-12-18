/** 主体尺寸与边界 Mixin。 */
import type { Declarations } from '../../rule'
import type { TokenInput } from '../../token'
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
  minHeight?: TokenInput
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
  border?: TokenInput | TokenInput[]
  borderColor?: TokenInput
  radius?: TokenInput
  cornerShape?: TokenInput
  outline?: {
    width?: TokenInput
    style?: TokenInput
    color?: TokenInput
    offset?: TokenInput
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

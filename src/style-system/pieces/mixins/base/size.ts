/** 控制主体的尺寸、上下限与宽高比例。 */
import type { JSSValuable } from '../../../content'
import type { Declarations } from '../../../rule'
import {
  $inlineSize, $blockSize, $minInlineSize, $minBlockSize, $maxInlineSize, $maxBlockSize,
  $width, $height, $minWidth, $minHeight, $maxWidth, $maxHeight, $aspectRatio,
} from '../../../key-registry'

/** 未指定的轴和限值留给所在布局。 */
export interface SizeOptions {
  inlineSize?: JSSValuable
  blockSize?: JSSValuable
  minInlineSize?: JSSValuable
  minBlockSize?: JSSValuable
  maxInlineSize?: JSSValuable
  maxBlockSize?: JSSValuable
  width?: JSSValuable
  height?: JSSValuable
  minWidth?: JSSValuable
  minHeight?: JSSValuable
  maxWidth?: JSSValuable
  maxHeight?: JSSValuable
  aspectRatio?: JSSValuable
}

/**
 * 控制元素自身的尺寸、上下限和宽高比。先写随书写方向变化的逻辑尺寸，再写固定轴的宽高。
 * 同一方向受两项约束时，物理尺寸优先。
 *
 * 默认排第 2 位。紧接 elevation，先交代占多大空间，再用 space 说明内外留白。
 * @param options - 尺寸、上下限及宽高比
 * @returns 主体尺寸声明
 * @example
 * rules('.Preview', size({ width: '100%', maxWidth: '40rem', aspectRatio: '16 / 9' })) // 宽度占满可用空间，最大 40rem，首选宽高比为 16∶9
 * rules('.Caption', size({ minBlockSize: '2em', minWidth: 0 })) // 横排至少高 2em，竖排仍可收窄
 */
export const size = (options: SizeOptions = {}): Declarations => [
  [$inlineSize, options.inlineSize],
  [$blockSize, options.blockSize],
  [$minInlineSize, options.minInlineSize],
  [$minBlockSize, options.minBlockSize],
  [$maxInlineSize, options.maxInlineSize],
  [$maxBlockSize, options.maxBlockSize],
  [$width, options.width],
  [$height, options.height],
  [$minWidth, options.minWidth],
  [$minHeight, options.minHeight],
  [$maxWidth, options.maxWidth],
  [$maxHeight, options.maxHeight],
  [$aspectRatio, options.aspectRatio],
]

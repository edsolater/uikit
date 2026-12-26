/** 主体的边框、形状与轮廓。 */
import type { Declarations } from '../../../rule'
import type { JSSValuable } from '../../../content'
import { joinTokens } from '../../token-factory/list'
import {
  $border,
  $borderWidth,
  $borderStyle,
  $borderColor,
  $borderTop,
  $borderBottom,
  $borderInlineStart,
  $borderRadius,
  $borderTopRightRadius,
  $borderBottomRightRadius,
  $borderShape,
  $cornerShape,
  $outline,
  $outlineColor,
  $outlineOffset,
  $outlineStyle,
  $outlineWidth,
} from '@/style-system/key-registry'

type BorderInput = JSSValuable | JSSValuable[]

/** 空间边界配置。单边边框和单角圆角保留其他方向的样式。 */
export interface BoundaryOptions {
  border?: BorderInput
  borderWidth?: JSSValuable
  borderStyle?: JSSValuable
  borderColor?: JSSValuable
  borderTop?: BorderInput
  borderBottom?: BorderInput
  borderInlineStart?: BorderInput
  radius?: JSSValuable
  borderTopRightRadius?: JSSValuable
  borderBottomRightRadius?: JSSValuable
  borderShape?: JSSValuable
  cornerShape?: JSSValuable
  outline?: {
    /** 整条轮廓，例如焦点状态下的轮廓变量。 */
    value?: JSSValuable
    width?: JSSValuable
    style?: JSSValuable
    color?: JSSValuable
    offset?: JSSValuable
  }
}

/**
 * 数组按边框简写的顺序连接，完整边框直接使用。
 * @param input - 边框值或组成边框的各项
 * @returns 一整条边框声明的值
 * @example
 * borderValue(['1px', 'solid', 'currentColor']) // 1px 实线，使用前景色
 */
function borderValue(input: BorderInput) {
  return Array.isArray(input) ? joinTokens(input, 'in-sequence') : input
}

/**
 * 控制元素的外形、边框和轮廓，包括边线颜色。前景色与背景色交给 paint。
 *
 * 默认排第 5 位。在布局之后、material 和 paint 之前，先勾勒外形再描述表面。
 * @param options - 边框、圆角和轮廓
 * @returns 空间边界的样式声明
 * @example
 * boundary({ radius: '4px' }) // 圆角为 4px
 * boundary({ borderInlineStart: ['3px', 'solid', 'currentColor'] }) // 只画行首一边
 * boundary({ outline: { value: '2px dashed', offset: '-2px' } }) // 虚线轮廓向内收 2px
 */
export const boundary = (options: BoundaryOptions = {}): Declarations => [
  [$border, borderValue(options.border)],
  [$borderWidth, options.borderWidth],
  [$borderStyle, options.borderStyle],
  [$borderColor, options.borderColor],
  [$borderTop, borderValue(options.borderTop)],
  [$borderBottom, borderValue(options.borderBottom)],
  [$borderInlineStart, borderValue(options.borderInlineStart)],
  [$borderRadius, options.radius],
  [$borderTopRightRadius, options.borderTopRightRadius],
  [$borderBottomRightRadius, options.borderBottomRightRadius],
  [$borderShape, options.borderShape],
  [$cornerShape, options.cornerShape],
  [$outline, options.outline?.value],
  [$outlineWidth, options.outline?.width],
  [$outlineStyle, options.outline?.style],
  [$outlineColor, options.outline?.color],
  [$outlineOffset, options.outline?.offset],
]

/** 选择对象的外距和内容到边界的留白。 */
import { isNumber, isObject } from '@edsolater/fnkit'
import { isJSSAtom, isJSSContent, isJSSProducer, type JSSValuable } from '../../../content'
import { atom, mapAtom } from '../../../atom'
import type { DeclarationObject } from '../../../rule'
import { isInFlowItem } from '../../conditions/layout'
import { add, multiply } from '../../functions/calc'
import { baseMargin, baseSpace } from '../../tokens/space'
import { joinTokens } from '../../token-factory/list'

/** 内边距方向配置。 */
export interface PaddingSides {
  block?: JSSValuable
  inline?: JSSValuable
  inlineStart?: JSSValuable
  top?: JSSValuable
  right?: JSSValuable
  bottom?: JSSValuable
  left?: JSSValuable
}

/** 单个数字和指定方向的数字按 baseSpace 的倍率换算。数组沿用 CSS 顺序，直接提供各位置的样式值。 */
export type PaddingInput = JSSValuable | JSSValuable[] | PaddingSides

/** 内距可选数字倍率、具体值或随字号调整的密度。 */
export type SpaceOptions = {
  /** 流内块方向外距。数字是 baseMargin 的倍率，长度可分别指定两端。 */
  margin?: JSSValuable
  /** 仅调整块末端的流内外距。 */
  marginBlockEnd?: JSSValuable
  /** 显式行向外距，可用 auto 使限宽内容居中，定位后仍生效。 */
  marginInline?: JSSValuable
} & (
  | { density?: 'compact' | 'comfortable'; padding?: never }
  | { padding?: PaddingInput; density?: never }
)

/**
 * 按所在位置的基础间距换算倍率。状态回调先读取原值，再换算选中的分支。
 * @param value - 数字倍率或具体样式值，支持 Atom 和延迟取值
 * @param base - 外距用 baseMargin，内距用 baseSpace
 * @returns 按倍率缩放的长度，具体样式值和 omit 原样保留
 * @example
 * spacingValue(3, baseMargin) // 三倍基础外距
 */
function spacingValue(value: JSSValuable, base: JSSValuable): JSSValuable {
  const input = isJSSProducer(value) ? atom(value) : value
  if (isJSSAtom(input)) return mapAtom(input, selected => spacingValue(selected, base))
  if (!isNumber(input)) return input
  return input === 1 ? base : multiply(base, input)
}

/**
 * 选择内距。精确方向只写已提供的边，密度随字号和基础间距缩放。
 * @param arg1 - 内距或密度选择
 * @returns 内容到自身边界的留白
 * @example
 * paddingDeclarations({ padding: { left: '8px' } }) // 只设置左侧
 */
function paddingDeclarations({ padding, density }: SpaceOptions): DeclarationObject {
  if (density) {
    const unit = add(multiply(baseSpace, 0.5), '0.25em')
    const block = density === 'compact' ? multiply(unit, 0.5) : unit
    return { 'padding-block': block, 'padding-inline': multiply(block, 2) }
  }
  if (padding === undefined) return {}
  if (Array.isArray(padding)) return { padding: joinTokens(padding, 'in-sequence') }
  if (isObject(padding) && !isJSSContent(padding)) {
    const sides = padding as PaddingSides
    return {
      'padding-block': spacingValue(sides.block, baseSpace),
      'padding-inline': spacingValue(sides.inline, baseSpace),
      'padding-inline-start': spacingValue(sides.inlineStart, baseSpace),
      'padding-top': spacingValue(sides.top, baseSpace),
      'padding-right': spacingValue(sides.right, baseSpace),
      'padding-bottom': spacingValue(sides.bottom, baseSpace),
      'padding-left': spacingValue(sides.left, baseSpace),
    }
  }
  return { padding: spacingValue(padding as JSSValuable, baseSpace) }
}

/**
 * 只为匹配 isInFlowItem 的元素换算块向外距，保留浮层和定位插件自己的外距。
 * @param value - 外距倍率或长度
 * @returns 仅在流内生效的外距
 * @example
 * flowMargin(0.5) // 流内使用一半的基础外距
 */
function flowMargin(value: JSSValuable) {
  return atom('omit', { [isInFlowItem]: spacingValue(value, baseMargin) })
}

/**
 * 控制元素的外距和内容到边缘的留白。子项之间的间距交给 contentLayout。
 * 块向外距只在流内生效。显式行向外距和内距不受流内条件限制。
 * UIKit 按元素身份、全屏状态和定位插件标记判断流内范围，不读取 CSS 的 position。
 * dialog、带 popover 属性的元素、全屏元素和标记了 absolute 或 fixed 插件的元素均排除在外。
 * 外距的数字乘以 baseMargin。padding 的单个数字或按方向指定的数字乘以 baseSpace，数组各项按原值使用。
 *
 * 默认排第 3 位。写在 size 之后、contentLayout 之前，先看元素周围和内部的留白，再看子项之间的距离。
 * @param options - 外距与内距，省略的项保留原样。内距可改用随字号变化的 density
 * @returns 所选的间距声明
 * @example
 * rules('.Note', space({ margin: 3, padding: 2 })) // 三倍块方向外距，四边两倍内距
 * rules('.Field', space({ margin: atom(0.5, { plain: 'omit' }), padding: '4px' })) // plain 状态让出外距，保留 4px 内距
 * rules('.Page', [size({ maxInlineSize: '60rem' }), space({ marginInline: 'auto' })]) // 行向尺寸最多 60rem，有剩余空间时居中
 */
export function space(options: SpaceOptions = {}): DeclarationObject {
  const declarations = paddingDeclarations(options)
  if (options.margin !== undefined) declarations['margin-block'] = flowMargin(options.margin)
  if (options.marginBlockEnd !== undefined) declarations['margin-block-end'] = flowMargin(options.marginBlockEnd)
  if (options.marginInline !== undefined) declarations['margin-inline'] = spacingValue(options.marginInline, baseMargin)
  return declarations
}

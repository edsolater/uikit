/** 设置字号、字重、行高与文字排版。 */
import { isObject } from '@edsolater/fnkit'
import { isJSSContent, type JSSValuable } from '../../../content'
import type { Declarations } from '../../../rule'
import {
  $font, $fontSize, $fontWeight, $lineHeight, $fontStyle, $letterSpacing, $textAlign, $whiteSpace,
  $fontVariantNumeric, $textTransform, $textDecoration, $textUnderlineOffset, $textWrap, $overflowWrap,
} from '../../../key-registry'
import { fontValue, type FontParts } from '../../token-factory/font'

/** 内部文字配置。 */
export interface ContentTextOptions {
  /** 完整字体简写会重置继承值，仅供需要明确字体环境的样式使用。 */
  font?: JSSValuable | FontParts
  fontSize?: JSSValuable
  fontWeight?: JSSValuable
  lineHeight?: JSSValuable
  fontStyle?: JSSValuable
  fontVariantNumeric?: JSSValuable
  letterSpacing?: JSSValuable
  textAlign?: JSSValuable
  whiteSpace?: JSSValuable
  textWrap?: JSSValuable
  overflowWrap?: JSSValuable
  textTransform?: JSSValuable
  textDecoration?: JSSValuable
  textUnderlineOffset?: JSSValuable
}

/**
 * 控制文字的字体、行距、字距、对齐、换行与装饰。文字颜色由 paint 的 fg 决定。
 *
 * 默认排第 8 位。在整体外观之后写。标题等以文字为主体的元素，可以先写决定信息层级的字号和字重。
 * @param options - 字体和文字布局设置
 * @returns 文字排版声明
 * @example
 * contentText({ fontSize: '14px' }) // 字号为 14px
 * contentText({ textWrap: 'pretty', overflowWrap: 'anywhere' }) // 优化段落换行，长词放不下时允许断开
 */
export const contentText = (
  options: ContentTextOptions = {},
): Declarations => [
  [
    $font,
    isObject(options.font) &&
    !isJSSContent(options.font) &&
    'family' in options.font
      ? fontValue(options.font)
      : options.font,
  ],
  [$fontSize, options.fontSize],
  [$fontWeight, options.fontWeight],
  [$lineHeight, options.lineHeight],
  [$fontStyle, options.fontStyle],
  [$fontVariantNumeric, options.fontVariantNumeric],
  [$letterSpacing, options.letterSpacing],
  [$textAlign, options.textAlign],
  [$whiteSpace, options.whiteSpace],
  [$textWrap, options.textWrap],
  [$overflowWrap, options.overflowWrap],
  [$textTransform, options.textTransform],
  [$textDecoration, options.textDecoration],
  [$textUnderlineOffset, options.textUnderlineOffset],
]

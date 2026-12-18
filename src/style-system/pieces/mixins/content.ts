/**
 * 内容排版 Mixin。
 *
 * 将文字和布局配置转换为声明，完整内容保持原身份。
 *
 * 让配方复用内容协议，避免将内容行为误当配置字段。
 */
import { isJSSContent } from '../../content'
import { isObject } from '@edsolater/fnkit'
import type { Declarations } from '../../rule'
import type { TokenInput } from '../../token'
import { joinTokens } from '../token-factory/list'
import {
  $font,
  $fontSize,
  $fontWeight,
  $lineHeight,
  $gap,
  $display,
  $alignItems,
  $justifyContent,
  $alignSelf,
  $padding,
  $paddingTop,
  $paddingRight,
  $paddingBottom,
  $paddingLeft,
} from '@/style-system/key-registry'
import { fontValue, type FontParts } from '../token-factory/font'

/** 内部文字配置。 */
export interface InnerTextMixinOptions {
  font?: TokenInput | FontParts
  fontSize?: TokenInput
  emphasis?: TokenInput
  leading?: TokenInput
}

/**
 * 生成内部文字的排版声明。
 * @param options - 字体和文字布局设置
 * @returns 文字排版声明
 * @example
 * contentText({ fontSize: '14px' }) // 字号为 14px
 */
export const contentText = (
  options: InnerTextMixinOptions = {},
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
  [$fontWeight, options.emphasis],
  [$lineHeight, options.leading],
]

/** 内边距方向配置。 */
export interface PaddingSides {
  top?: TokenInput
  right?: TokenInput
  bottom?: TokenInput
  left?: TokenInput
}

/** 内边距：完整值、CSS 顺序位置值或指定方向。 */
export type PaddingInput = TokenInput | TokenInput[] | PaddingSides

/** 内容布局配置；center 负责选择实现并完成居中，省略 mode 不改变排列。 */
export interface ContentLayoutMixinOptions {
  mode?: 'center'
  /** 主体在父容器中的自身对齐，不随 mode 隐式设置。 */
  alignSelf?: TokenInput
  gap?: TokenInput
  padding?: PaddingInput
}

/**
 * 生成内容布局声明。
 * @param options - 内容排列和间距设置
 * @returns 内容布局声明
 * @example
 * contentLayout({ mode: 'center' }) // 内容居中
 */
export const contentLayout = (
  options: ContentLayoutMixinOptions = {},
): Declarations => [
  options.mode === 'center'
    ? [
        [$display, 'inline-flex'],
        [$alignItems, 'center'],
        [$justifyContent, 'center'],
      ]
    : undefined,
  [$alignSelf, options.alignSelf],
  [$gap, options.gap],
  paddingDeclarations(options.padding),
]

/**
 * 内边距声明；未指定的方向不赋值。
 * @param input - 各方向的留白
 * @returns 已指定方向的内边距声明
 * @example
 * paddingDeclarations(input) // 省略的方向不写入样式
 */
function paddingDeclarations(input: PaddingInput): Declarations {
  if (Array.isArray(input)) return [[$padding, joinTokens(input, 'in-sequence')]]
  if (isObject(input) && !isJSSContent(input)) {
    const sides = input as PaddingSides
    return [
      [$paddingTop, sides.top],
      [$paddingRight, sides.right],
      [$paddingBottom, sides.bottom],
      [$paddingLeft, sides.left],
    ]
  }
  return [[$padding, input as TokenInput]]
}

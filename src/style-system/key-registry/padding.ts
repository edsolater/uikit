/**
 * 内部留白的属性目标。
 *
 * 定义内容与盒子边界之间的留白；物理和逻辑方向同处。
 *
 * 让同一用途的声明在一处查找与维护。
 */
import { key } from '@/style-system/key-definition'
import { isString } from '@edsolater/fnkit'

export const $paddingBlockEnd = key('padding-block-end')

export const $paddingBlockStart = key('padding-block-start')

export const $paddingBottom = key('padding-bottom')

export const $paddingInlineEnd = key('padding-inline-end')

export const $paddingInlineStart = key('padding-inline-start')

export const $paddingLeft = key('padding-left')

export const $paddingRight = key('padding-right')

export const $paddingTop = key('padding-top')

const isPaddingLength = (value: unknown): boolean =>
  value === 0 ||
  (isString(value) &&
    /^(?:0|(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|%))$/i.test(value))

export const $padding = key('padding', {
  shorthand: {
    longhands: [$paddingTop, $paddingRight, $paddingBottom, $paddingLeft],
    positions: [
      [0, 0, 0, 0],
      [0, 1, 0, 1],
      [0, 1, 2, 1],
      [0, 1, 2, 3],
    ],
    isLiteral: isPaddingLength,
  },
})

export const $paddingBlock = key('padding-block', {
  shorthand: {
    longhands: [$paddingBlockStart, $paddingBlockEnd],
    positions: [
      [0, 0],
      [0, 1],
    ],
    isLiteral: isPaddingLength,
  },
})

export const $paddingInline = key('padding-inline', {
  shorthand: {
    longhands: [$paddingInlineStart, $paddingInlineEnd],
    positions: [
      [0, 0],
      [0, 1],
    ],
    isLiteral: isPaddingLength,
  },
})

/** 内部留白的 CSS 原名与具名 Key 对应表。 */
export const paddingKeys = {
  'padding': $padding,
  'padding-block': $paddingBlock,
  'padding-block-end': $paddingBlockEnd,
  'padding-block-start': $paddingBlockStart,
  'padding-bottom': $paddingBottom,
  'padding-inline': $paddingInline,
  'padding-inline-end': $paddingInlineEnd,
  'padding-inline-start': $paddingInlineStart,
  'padding-left': $paddingLeft,
  'padding-right': $paddingRight,
  'padding-top': $paddingTop,
}

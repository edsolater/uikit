/**
 * 可收缩文本 Mixin。
 *
 * 组织单行文字的最小宽度与溢出省略样式。
 *
 * 承载区可以与文字共用保留宽度，只有文字需要截断。
 */
import { token } from '../../../token'

/**
 * 可收缩文字与承载区共用的最小可见宽度，默认各自保留 1.5em。
 * 默认值只在根上发布，避免在文字上遮住祖先提供的宽度。
 * @example
 * rules('.ReadingPane', [shrinkableTextMinWidth, '3em']) // 区域内统一保留 3em
 * rules('.TitleRegion', size({ minWidth: shrinkableTextMinWidth })) // 承载区只预留宽度
 * rules('.Title', shrinkableText) // 文字还会在溢出时显示省略号
 */
export const shrinkableTextMinWidth = token('1.5em', {
  name: 'shrinkable-text-min-width',
  address: ':root',
})

/**
 * 单行文字沿用所在区域的 shrinkableTextMinWidth，溢出时显示省略号，原文保持完整。
 *
 * 默认排第 10 位。在排版和交互反馈之后、普通 CSS 之前写，补充空间不足时的表现。
 * @example
 * rules('.Title', shrinkableText) // 单行标题超出可用宽度时显示省略号
 */
export const shrinkableText = {
  'min-width': shrinkableTextMinWidth,
  'white-space': 'nowrap',
  'overflow': 'hidden',
  'text-overflow': 'ellipsis',
}

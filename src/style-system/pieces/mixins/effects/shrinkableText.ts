/**
 * 可收缩文本 Mixin。
 *
 * 定义单行文字的最小宽度与溢出省略行为。
 *
 * 让不同组件共享同一文字收缩能力。
 */
import { token } from '../../../token'

/** 可收缩文字及其承载区域保留的最小可见宽度。 */
export const shrinkableTextMinWidth = token('1.5em', { name: 'shrinkable-text-min-width' })

/**
 * 控制单行文字的最小可见宽度和溢出省略。父布局分配可用宽度，超出时显示省略号，原文保持完整。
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

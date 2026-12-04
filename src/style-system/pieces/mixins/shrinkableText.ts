/**
 * 可收缩文本 Mixin。
 *
 * 定义单行文字的最小宽度与溢出省略行为。
 *
 * 让不同组件共享同一文字收缩能力。
 */
import { token } from '../../token'

/** 可收缩文字及其承载区域保留的最小可见宽度。 */
export const shrinkableTextMinWidth = token('1.5em', { name: 'shrinkable-text-min-width' })

/** 有可分配宽度的文字盒超出时以省略号表示；父布局负责分配空间，完整内容不变。 */
export const shrinkableText = {
  'min-width': shrinkableTextMinWidth,
  'white-space': 'nowrap',
  'overflow': 'hidden',
  'text-overflow': 'ellipsis',
}

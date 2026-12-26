/**
 * Label 的字段标题与帮助入口样式。
 *
 * 维持标题和问号的行内对齐、间隔及文字层次，并响应结构查看。
 *
 * 让可见标题在字段组合中紧凑呈现，提示浮层独立定位。
 */
import { componentName } from './Label.prop'
import { rules, size, contentLayout, paint, contentText, clickable, atom, stateCondition } from '@/style-system'
import { helpSize } from '../Help/Help.style'

rules(`.${componentName}`, [
  // 横排时预留帮助入口的高度，竖排时仍允许宽度收缩。
  size({ minBlockSize: helpSize, minWidth: 0 }),
  contentLayout({ display: 'inline-flex', alignItems: 'center', gap: '4px' }),
  paint({ fg: '#64748b' }),
  contentText({ fontSize: '13px' }),
])

/** 结构查看时只隐藏标签文字，保留帮助入口。 */
const isStructureViewOpen = stateCondition('body:has(.StructureViewOverlay:popover-open) &')

rules([`.${componentName}`, '> label'], [
  clickable({ cursor: 'pointer' }),
  { visibility: atom('omit', { [isStructureViewOpen]: 'hidden' }) },
])

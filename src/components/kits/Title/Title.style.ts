/**
 * 正文标题的内容单元样式。
 *
 * 组织标题与说明之间的层次和间距。
 *
 * 不接管说明内部的材料。
 */
import { rules, token } from '@/style-system'

/** 正文标题的字号、字重和内容间距。 */
export const titleTextSize = token('1.25em', { name: 'title-text-size' })
/** 正文标题文字的强调程度。 */
export const titleFontWeight = token(600, { name: 'title-font-weight' })
/** 标题单元之前的外部留白。 */
export const titleSpaceBefore = token('0px', { name: 'title-space-before' })
/** 标题单元之后的外部留白。 */
export const titleSpaceAfter = token('0px', { name: 'title-space-after' })

rules('.Title', {
  'font-size': titleTextSize,
  'font-weight': titleFontWeight,
  'margin-block-start': titleSpaceBefore,
  'margin-block-end': titleSpaceAfter,
  'margin-trim': 'block',
})

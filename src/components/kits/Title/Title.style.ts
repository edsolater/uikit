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
rules('.Title', {
  // 黑魔法：Title 根打开行内排版领域，供后代读取行内块值。Flex 或 Grid 可重置该值。
  '--special-variable': 'inline-block',
  'font-size': titleTextSize,
  'font-weight': titleFontWeight,
  'margin-trim': 'block',
})

/**
 * 正文标题的内容单元样式。
 *
 * 组织标题与说明之间的层次和间距。
 *
 * 不接管说明内部的材料。
 */
import { baseSpace, multiply, rules, token } from '@/style-system'

/** 正文标题的字号、字重和内容间距。 */
export const titleTextSize = token('1.25em', { name: 'title-text-size' })
/** 正文标题文字的强调程度。 */
export const titleFontWeight = token(600, { name: 'title-font-weight' })
/** 正文标题与说明之间的间距。 */
export const titleGap = token(multiply(baseSpace, 0.5), { name: 'title-gap' })
/** 正文标题组默认不额外增加首尾外边距。 */
export const titleSpaceBefore = token('0px', { name: 'title-space-before' })
/** 无说明时由主标题承接；有说明时由说明承接。 */
export const titleSpaceAfter = token('0px', { name: 'title-space-after' })

// Title 拥有这些 rem/px 变量，主内容与所属 Description 共同消费。
rules('.Title', {
  '--uikit-title-space-before': titleSpaceBefore,
  '--uikit-title-space-after': titleSpaceAfter,
  '--uikit-title-gap': titleGap,
  'font-size': titleTextSize,
  'font-weight': titleFontWeight,
})
rules('.Title-content', {
  'margin-block-start': 'var(--uikit-title-space-before)',
  'margin-block-end': 'var(--uikit-title-space-after)',
})

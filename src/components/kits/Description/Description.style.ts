/**
 * 说明的辅助文字样式。
 *
 * 从所属标题继承字号，使用弱化的主题材料。
 *
 * 不接管标题自身的布局与外观。
 */
import { colorMix, contentColorTheme, rules, stateCondition, surfaceColorTheme, token } from '@/style-system'

/** 说明相对所属标题的字号。 */
export const descriptionTextSize = token('0.75em', { name: 'description-text-size' })
/** 说明文字的字重。 */
export const descriptionFontWeight = token('normal', { name: 'description-font-weight' })
/** 说明使用弱化的主题文字颜色。 */
export const descriptionColor = token(colorMix([contentColorTheme, 0.7], [surfaceColorTheme, 0.3]), {
  name: 'description-color',
})

/** 说明紧随所属标题时消费 owner 的根字号或像素间距。 */
const followsTitle = stateCondition(':is(.Heading, .Title-content) + &')
/** Heading 分隔线前的留白只由其所属说明承接。 */
const followsHeading = stateCondition('.Heading + &')

rules('.Description', {
  'font-size': descriptionTextSize,
  'font-weight': descriptionFontWeight,
  'color': descriptionColor,
  // 变量由 Heading 或 Title 提供；默认 after 为零或不小于 gap，使折叠结果为 gap。
  'margin-block-start': token('0', {
    name: 'description-space-before',
    state: [[followsTitle, 'calc(var(--uikit-title-gap) - var(--uikit-title-space-after))']],
  }),
  'margin-block-end': token('0', {
    name: 'description-space-after',
    state: [[followsTitle, 'var(--uikit-title-space-after)']],
  }),
  'padding-block-end': token('0', {
    name: 'description-divider-space',
    state: [[followsHeading, 'var(--uikit-heading-divider-space)']],
  }),
})

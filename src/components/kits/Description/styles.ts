/**
 * 说明的辅助文字样式。
 *
 * 从所属标题继承字号，并拥有自身的间距和主题文字材料。
 *
 * 不接管标题自身的布局与外观。
 */
import { rules, space, paint, contentText, colorMix, contentColorTheme, surfaceColorTheme, token } from '@/style-system'

/** 说明相对所属标题的字号。 */
export const descriptionTextSize = token('0.75em', { name: 'description-text-size' })
/** 说明文字的字重。 */
export const descriptionFontWeight = token('normal', { name: 'description-font-weight' })
/** 说明使用弱化的主题文字颜色。 */
export const descriptionColor = token(colorMix([contentColorTheme, 0.7], [surfaceColorTheme, 0.3]), {
  name: 'description-color',
})

rules('.Description', [
  space({ margin: 0.5 }),
  paint({ fg: descriptionColor }),
  contentText({ fontSize: descriptionTextSize, fontWeight: descriptionFontWeight }),
  { 'margin-trim': 'block' },
])

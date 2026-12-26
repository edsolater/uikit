/** Card 示例的排列与文字层次。 */
import {
  rules,
  contentLayout,
  paint,
  contentText,
  baseSpace,
  multiply,
  contentColorTheme,
  surfaceColorTheme,
  colorMix,
} from '@/style-system'

rules('.card-example-grid', contentLayout({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: multiply(baseSpace, 1.5),
}))
rules('.card-example-item strong', paint({ fg: contentColorTheme }))
rules('.card-example-item span', [
  paint({ fg: colorMix([contentColorTheme, 0.7], [surfaceColorTheme, 0.3]) }),
  contentText({ lineHeight: 1.5 }),
])

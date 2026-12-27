/** 示例主页的条目、类别和响应式布局。 */
import {
  rules,
  elevation,
  size,
  space,
  contentLayout,
  boundary,
  paint,
  contentText,
  conditionToken,
  joinTokens,
  token,
  atom,
  stateCondition,
  baseSpace,
  baseRadius,
  baseBorderWidth,
  contentColorTheme,
  surfaceColorTheme,
  boundaryColorTheme,
  accentColorTheme,
  textSize,
  fontWeight,
  multiply,
} from '@/style-system'
import './ExampleDashboard.style'

/** 首页列表在不超过 1100px 时改为四列，窄屏条件优先。 */
const isMedium = conditionToken(stateCondition('@media (max-width: 1100px)'), 'example-medium')
/** 每个条目在自己的类别标签上提供底色。 */
export const categoryColor = token('transparent', 'example-category-color')

rules('.example-home', [
  size({ inlineSize: 'min(100%, 1600px)' }),
  space({ marginInline: 'auto' }),
  contentLayout({ display: 'grid', gap: multiply(baseSpace, 6) }),
])
rules('.example-home-head', contentLayout({ display: 'grid', gap: multiply(baseSpace, 0.5) }))
rules('.example-home-kicker', [
  paint({ fg: accentColorTheme }),
  contentText({
    fontSize: multiply(textSize, 0.75),
    fontWeight: multiply(fontWeight, 1.25),
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
  }),
])
rules('.example-home-head h1', contentText({ fontSize: '40px', lineHeight: 1 }))

rules('.example-list', contentLayout({
  display: 'grid',
  gridTemplateColumns: atom('repeat(6, minmax(0, 1fr))', {
    'example-medium': 'repeat(4, minmax(0, 1fr))',
    'example-narrow': 'repeat(2, minmax(0, 1fr))',
  }),
  gap: atom(multiply(baseSpace, 3), { 'example-narrow': baseSpace }),
}))

rules('.example-link', [
  size({ minInlineSize: 0, aspectRatio: atom('16 / 10', { 'example-narrow': 1.25 }) }),
  contentLayout({ display: 'grid', alignContent: 'end' }),
  boundary({
    border: [baseBorderWidth, 'solid', boundaryColorTheme],
    radius: multiply(baseRadius, 3),
    outline: {
      width: atom(0, { focusVisible: '2px' }),
      style: 'solid',
      color: accentColorTheme,
      offset: '3px',
    },
  }),
  paint({ fg: contentColorTheme, bg: surfaceColorTheme }),
  { position: 'relative', overflow: 'hidden' },
])
rules('.example-link-thumbnail', [
  elevation({ opacity: 0.5 }),
  size({ inlineSize: '100%', blockSize: '100%' }),
  {
    'position': 'absolute',
    'inset': 0,
    'object-fit': 'cover',
    'mask-image': 'linear-gradient(to bottom, black 0 42%, transparent 80% 100%)',
  },
])
rules('.example-link-ribbon', [
  space({ padding: atom('5px 12px', { 'example-narrow': '5px 10px' }) }),
  boundary({ borderTopRightRadius: baseRadius, borderBottomRightRadius: baseRadius }),
  paint({ fg: 'white', bg: categoryColor }),
  contentText({
    fontSize: atom('11px', { 'example-narrow': '10px' }),
    fontWeight: multiply(fontWeight, 1.25),
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
  }),
  {
    'position': 'absolute',
    'z-index': 2,
    'inset-block-start': atom(0, { 'example-narrow': multiply(baseSpace, 0.5) }),
    'inset-inline-start': 0,
  },
])

/** 文字上方留出缩略图区域，窄屏时缩小留白。 */
const copyPadding = atom(
  joinTokens(['48px', multiply(baseSpace, 1.5), multiply(baseSpace, 1.5)], 'in-sequence'),
  { 'example-narrow': joinTokens(['40px', baseSpace, baseSpace], 'in-sequence') },
)

rules('.example-link-copy', [
  space({ padding: copyPadding }),
  contentLayout({ display: 'grid', gap: multiply(baseSpace, 0.25) }),
  contentText({ textAlign: 'end' }),
  { 'position': 'relative', 'z-index': 1 },
])
rules('.example-link h2', [
  space({ marginBlockEnd: '4px' }),
  contentText({ fontSize: '17px', lineHeight: 1.15, overflowWrap: 'anywhere' }),
])
rules('.example-link p', [elevation({ opacity: 0.72 }), contentText({ fontSize: '11px', lineHeight: 1.35 })])

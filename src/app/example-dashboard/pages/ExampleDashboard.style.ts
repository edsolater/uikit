/** 示例浏览与详情页面的布局和内容样式。 */
import {
  rules,
  size,
  space,
  contentLayout,
  boundary,
  paint,
  contentText,
  atom,
  createJSSContent,
  conditionToken,
  joinTokens,
  stateCondition,
  baseSpace,
  baseRadius,
  textSize,
  fontWeight,
  contentColorTheme,
  surfaceColorTheme,
  accentColorTheme,
  brandColorTheme,
  canvasColorTheme,
  multiply,
  colorMix,
} from '@/style-system'

/** 示例页面各自按视口判断，宽度不超过 640px 时收紧留白并改为两列。 */
const isNarrow = conditionToken(stateCondition('@media (max-width: 640px)'), 'example-narrow')
const muted = colorMix([contentColorTheme, 0.7], [surfaceColorTheme, 0.3])
const smallText = multiply(textSize, 0.75)
const semibold = multiply(fontWeight, 1.25)

/** 窄屏时按主题间距收紧页面四周的留白。 */
const shellPadding = atom('24px clamp(16px, 5vw, 80px) 96px', {
  'example-narrow': joinTokens([multiply(baseSpace, 3), multiply(baseSpace, 1.5), multiply(baseSpace, 4)], 'in-sequence'),
})

const shellAccent = colorMix([accentColorTheme, 0.2], 'transparent')
const shellBrand = colorMix([brandColorTheme, 0.14], 'transparent')
const shellCanvas = colorMix([canvasColorTheme, 0.9], [accentColorTheme, 0.1])
const shellBackground = createJSSContent(
  resolve =>
    `radial-gradient(circle at 14% -6%, ${resolve(shellAccent)}, transparent 38%), radial-gradient(circle at 88% 8%, ${resolve(shellBrand)}, transparent 34%), linear-gradient(180deg, ${resolve(shellCanvas)}, ${resolve(canvasColorTheme)})`,
  [shellAccent, shellBrand, shellCanvas, canvasColorTheme],
)

rules('.example-shell', [
  size({ minBlockSize: '100svb' }),
  space({ padding: shellPadding }),
  contentLayout({ display: 'grid', alignContent: 'start', gap: multiply(baseSpace, 4) }),
  { 'background-image': shellBackground, 'background-attachment': 'fixed' },
])
rules('.example-card-head', contentLayout({ display: 'grid', gap: multiply(baseSpace, 0.25) }))
rules('.example-card-head > span', [
  paint({ fg: accentColorTheme }),
  contentText({ fontSize: smallText, fontWeight: semibold, letterSpacing: '0.12em', textTransform: 'uppercase' }),
])
rules('.example-card-head :is(h1, h2)', contentText({ fontSize: '28px', fontWeight: semibold, letterSpacing: 0 }))
rules('.example-card > p', [
  size({ maxInlineSize: '68ch' }),
  paint({ fg: muted }),
  contentText({ fontSize: '15px', lineHeight: 1.6 }),
])
rules('.button-row', contentLayout({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: atom(baseSpace, { 'example-narrow': multiply(baseSpace, 0.5) }),
}))
rules('.button-example-grid', contentLayout({
  display: 'grid',
  gridTemplateColumns: 'max-content repeat(4, minmax(0, 1fr))',
  alignItems: 'center',
  gap: joinTokens([baseSpace, multiply(baseSpace, 1.5)], 'in-sequence'),
}))
rules('.button-example-grid > div', size({ minInlineSize: 0 }))
rules('.button-example-head, .button-example-label', [
  paint({ fg: muted }),
  contentText({ fontSize: smallText, fontWeight: semibold }),
])
rules('.button-size-stack, .input-row', contentLayout({ display: 'grid', gap: baseSpace }))
rules('.example-stack', contentLayout({ display: 'grid', gap: multiply(baseSpace, 1.5) }))

/** 详情与缺失提示使用同一阅读宽度。 */
const detailWidth = [size({ inlineSize: 'min(100%, 1120px)' }), space({ marginInline: 'auto' })]

rules('.example-detail', [detailWidth, contentLayout({ display: 'grid', gap: multiply(baseSpace, 2) })])
rules('.example-missing', [detailWidth, contentLayout({ display: 'grid' })])
rules('.example-back', [size({ inlineSize: 'fit-content' }), paint({ fg: accentColorTheme })])
rules('.popover-row', contentLayout({ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: baseSpace }))
rules('.title-card', [
  space({ padding: joinTokens([multiply(baseSpace, 2), multiply(baseSpace, 3)], 'in-sequence') }),
  contentLayout({ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: multiply(baseSpace, 1.5) }),
  boundary({ radius: multiply(baseRadius, 3) }),
  paint({ bg: surfaceColorTheme }),
])
rules('.title-card strong', [paint({ fg: contentColorTheme }), contentText({ fontSize: textSize })])
rules('.structure-case', [
  space({ padding: joinTokens([multiply(baseSpace, 1.5), multiply(baseSpace, 2)], 'in-sequence') }),
  boundary({ border: '1px solid #d0d7de', radius: multiply(baseRadius, 2) }),
  paint({ bg: '#ffffff' }),
  { position: 'relative' },
])
rules('.structure-tag', [
  size({ width: 'fit-content' }),
  space({ padding: joinTokens([multiply(baseSpace, 0.25), baseSpace], 'in-sequence') }),
  boundary({ radius: baseRadius }),
  paint({ fg: 'white', bg: 'red' }),
  contentText({ fontSize: smallText, fontWeight: semibold }),
])
rules('.structure-button', [
  size({ width: 'fit-content', minHeight: '36px' }),
  space({ padding: joinTokens([0, multiply(baseSpace, 2)], 'in-sequence') }),
  boundary({ border: '1px solid #d0d7de', radius: multiply(baseRadius, 2) }),
  paint({ fg: '#111111', bg: '#ffffff' }),
  { position: 'relative' },
])
rules('.structure-red-dot', [
  size({ width: '8px', height: '8px' }),
  boundary({ radius: '50%' }),
  paint({ bg: 'red' }),
  { position: 'absolute', top: '6px', right: '6px' },
])
rules('.structure-manager', [
  space({ padding: 1 }),
  contentLayout({ display: 'grid', gap: baseSpace }),
  boundary({ border: '2px solid red', radius: multiply(baseRadius, 3) }),
  paint({ bg: '#fff5f5' }),
])
rules(
  ['.structure-manager', '&::before'],
  [
    paint({ fg: 'red' }),
    contentText({ fontSize: smallText, fontWeight: semibold }),
    { content: '"wrapper from plugin"' },
  ],
)
rules('.structure-editor', [
  space({ padding: 1.5 }),
  contentLayout({ display: 'grid', gap: multiply(baseSpace, 0.5) }),
  boundary({ border: '1px solid #d0d7de', radius: multiply(baseRadius, 2) }),
  paint({ bg: '#ffffff' }),
])
rules('.structure-editor-title', [paint({ fg: '#111111' }), contentText({ fontWeight: semibold })])
rules('.structure-editor-body', paint({ fg: '#555555' }))
rules('.structure-note', [paint({ fg: '#555555' }), contentText({ fontSize: smallText })])

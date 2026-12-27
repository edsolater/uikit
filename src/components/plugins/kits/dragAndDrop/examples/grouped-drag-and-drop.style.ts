/** 拖拽示例共享的布局、拖动源与接收状态。 */
import {
  rules,
  size,
  space,
  contentLayout,
  boundary,
  paint,
  contentText,
  atom,
  token,
  transitionValue,
  multiply,
  colorMix,
  baseSpace,
  baseRadius,
  baseBorderWidth,
  textSize,
  fontWeight,
  brandColorTheme,
  badColorTheme,
  goodColorTheme,
  surfaceColorTheme,
  contentColorTheme,
  boundaryColorTheme,
  motionDuration,
  motionEasing,
} from '@/style-system'
import '../droppable/droppable.style'

/** 卡片和接收区共享的过渡时长。 */
const duration = multiply(motionDuration, 2 / 3)

/** 拖放状态改变时，边框和底色平滑切换。 */
const transition = transitionValue(
  ['border-color', duration, motionEasing],
  ['background-color', duration, motionEasing],
  ['transform', duration, motionEasing],
)

rules('.drag-drop-example-grid', contentLayout({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
  gap: multiply(baseSpace, 1.5),
}))
rules('.drag-drop-example-stack', contentLayout({ display: 'grid', gap: baseSpace }))

/** 拖动源和接收区的最小高度。 */
const sharedSize = size({ minBlockSize: '108px' })

/** 分组和两种拖放区域的内距。 */
const padding = space({ padding: 1.5 })

/** 分组和两种拖放区域的圆角。 */
const radius = multiply(baseRadius, 3)

rules('.drag-drop-example-card', [
  sharedSize,
  padding,
  contentLayout({ display: 'grid', placeItems: 'center' }),
  boundary({
    borderWidth: baseBorderWidth,
    borderStyle: 'solid',
    borderColor: colorMix([brandColorTheme, 0.45], boundaryColorTheme),
    radius,
  }),
  paint({ fg: contentColorTheme, bg: colorMix([brandColorTheme, 0.12], surfaceColorTheme) }),
  contentText({ fontWeight: multiply(fontWeight, 1.25), textAlign: 'center' }),
  { 'cursor': atom('grab', { active: 'grabbing' }), 'user-select': 'none', transition },
])

/** 示例接收区及其结果文字共享的接收状态，默认 0，收到材料后为 1。 */
const received = token(0, { name: 'drop-received', address: '.drag-drop-example-target' })

rules('.drag-drop-example-target', [
  sharedSize,
  padding,
  contentLayout({ display: 'grid', placeItems: 'center', alignContent: 'center', gap: multiply(baseSpace, 0.5) }),
  boundary({
    borderWidth: '2px',
    borderStyle: atom('dashed', { 'drop-received': 'solid' }),
    borderColor: atom(boundaryColorTheme, {
      'drop-hovering': badColorTheme,
      'drop-acceptable': goodColorTheme,
      'drop-received': goodColorTheme,
    }),
    radius,
  }),
  paint({
    fg: contentColorTheme,
    bg: atom(colorMix([surfaceColorTheme, 0.8], 'transparent'), {
      'drop-hovering': colorMix([badColorTheme, 0.08], surfaceColorTheme),
      'drop-acceptable': colorMix([goodColorTheme, 0.1], surfaceColorTheme),
      'drop-received': colorMix([goodColorTheme, 0.12], surfaceColorTheme),
    }),
  }),
  contentText({ textAlign: 'center' }),
  { transition },
])

/** 接收区内播报拖放结果的文字。 */
const result = '.drag-drop-example-target-result'

/** 结果文字在自身响应主题，接收完成时改用成功色。 */
const resultColor = token(contentColorTheme, {
  name: 'drag-example-result-color',
  address: result,
  state: { 'drop-received': goodColorTheme },
})

rules(result, [
  size({ maxInlineSize: '100%' }),
  paint({ fg: resultColor }),
  contentText({
    fontSize: multiply(textSize, 0.75),
    fontWeight: atom(fontWeight, { 'drop-received': multiply(fontWeight, 1.25) }),
    overflowWrap: 'anywhere',
  }),
])
rules('.drag-drop-example-result', [
  size({ minBlockSize: '24px' }),
  paint({ fg: contentColorTheme }),
  contentText({ fontSize: multiply(textSize, 0.75) }),
])
rules('.drag-drop-example-group', [
  padding,
  contentLayout({ display: 'grid', gap: baseSpace }),
  boundary({ borderWidth: baseBorderWidth, borderStyle: 'solid', borderColor: boundaryColorTheme, radius }),
  paint({ bg: colorMix([surfaceColorTheme, 0.72], 'transparent') }),
])
rules('.drag-drop-example-group > strong', paint({ fg: contentColorTheme }))

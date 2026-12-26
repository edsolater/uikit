/** 画布与节点的定位、方向边和脉冲的默认呈现。 */
import {
  rules,
  elevation,
  size,
  contentLayout,
  paint,
  contentText,
  isReducedMotion,
  space,
  accentColorTheme,
  animationName,
  animationValue,
  colorMix,
  condition,
  contentColorTheme,
  surfaceColorTheme,
  atom,
  stateCondition,
} from '@/style-system'

rules('.GraphCanvas', [space({ margin: 1 })])

/** 平移画布时切换抓取手势，避免拖动误选文字。 */
const isDragging = stateCondition('&[data-dragging]')

rules('.GraphCanvasViewport', [
  size({ blockSize: 'clamp(22rem, 60dvh, 34rem)' }),
  paint({ bg: surfaceColorTheme }),
  {
    position: 'relative',
    'container-type': 'inline-size',
    overflow: 'hidden',
    'touch-action': 'none',
    cursor: atom('grab', { [isDragging]: 'grabbing' }),
    'user-select': atom('omit', { [isDragging]: 'none' }),
  },
])

rules('.GraphCanvasWorld', {
  position: 'absolute',
  inset: '50% auto auto 50%',
  'transform-origin': '0 0',
  transform: 'var(--graph-transform)',
})

rules('.GraphCanvasNode', [
  size({ inlineSize: 'clamp(8rem, 43cqi, 13rem)' }),
  contentLayout({ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }),
  paint({ bg: surfaceColorTheme }),
  {
    position: 'absolute',
    inset: 'var(--graph-y) auto auto var(--graph-x)',
    transform: 'translate(-50%, -50%)',
  },
])

rules('.GraphCanvasEdges', [
  paint({ fg: colorMix([contentColorTheme, 0.34], [surfaceColorTheme, 0.66]) }),
  { 'position': 'absolute', 'inset': 0, 'overflow': 'visible', 'pointer-events': 'none' },
])

rules('.GraphCanvasEdge', { fill: 'none', stroke: 'currentColor', 'stroke-width': 2 })
rules('.GraphCanvasArrow', { fill: 'currentColor' })
const pulse = animationName('graph-canvas-pulse', [
  [[condition('from')], 'stroke-dashoffset', 16],
  [[condition('from')], 'opacity', 1],
  [[condition('85%')], 'stroke-dashoffset', -86],
  [[condition('85%')], 'opacity', 1],
  [[condition('to')], 'stroke-dashoffset', -100],
  [[condition('to')], 'opacity', 0],
])
rules('.GraphCanvasPulse', [
  elevation({ opacity: 0 }),
  {
    'fill': 'none',
    'stroke': accentColorTheme,
    'stroke-width': 3,
    'stroke-linecap': 'round',
    'stroke-dasharray': '16 100',
    'animation': atom(animationValue({ name: pulse, duration: '1.05s', easing: 'linear' }), { [isReducedMotion]: 'none' }),
  },
])

rules('.GraphCanvasEmpty', [
  contentLayout({ display: 'grid', placeContent: 'center' }),
  contentText({ textAlign: 'center' }),
  { position: 'absolute', inset: 0 },
])


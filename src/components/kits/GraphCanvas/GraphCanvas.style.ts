/** 画布与节点的定位、方向边和脉冲的默认呈现。 */
import {
  margin,
  accentColorTheme,
  animationName,
  animationValue,
  colorMix,
  condition,
  contentColorTheme,
  rules,
  stateCondition,
  surfaceColorTheme,
  token,
} from '@/style-system'

rules('.GraphCanvas', [margin()])

rules('.GraphCanvasViewport', {
  position: 'relative',
  'container-type': 'inline-size',
  'block-size': 'clamp(22rem, 60dvh, 34rem)',
  overflow: 'hidden',
  'touch-action': 'none',
  cursor: 'grab',
  background: surfaceColorTheme,
})

rules('.GraphCanvasViewport[data-dragging]', { cursor: 'grabbing', 'user-select': 'none' })

rules('.GraphCanvasWorld', {
  position: 'absolute',
  inset: '50% auto auto 50%',
  'transform-origin': '0 0',
  transform: 'var(--graph-transform)',
})

rules('.GraphCanvasNode', {
  position: 'absolute',
  inset: 'var(--graph-y) auto auto var(--graph-x)',
  transform: 'translate(-50%, -50%)',
  'inline-size': 'clamp(8rem, 43cqi, 13rem)',
  display: 'grid',
  'grid-template-columns': 'minmax(0, 1fr)',
  background: surfaceColorTheme,
})

rules('.GraphCanvasEdges', {
  position: 'absolute',
  inset: 0,
  overflow: 'visible',
  'pointer-events': 'none',
  color: colorMix([contentColorTheme, 0.34], [surfaceColorTheme, 0.66]),
})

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
const pulseAnimation = token(animationValue({ name: pulse, duration: '1.05s', easing: 'linear' }), {
  name: 'graph-canvas-pulse-animation',
  state: [[stateCondition('@media (prefers-reduced-motion: reduce)'), 'none']],
})
rules('.GraphCanvasPulse', {
  fill: 'none',
  stroke: accentColorTheme,
  'stroke-width': 3,
  'stroke-linecap': 'round',
  'stroke-dasharray': '16 100',
  opacity: 0,
  animation: pulseAnimation,
})

rules('.GraphCanvasEmpty', {
  position: 'absolute',
  inset: 0,
  display: 'grid',
  'place-content': 'center',
  'text-align': 'center',
})


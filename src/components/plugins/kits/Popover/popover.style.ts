/**
 * Popover 的原生定位与开关动效。
 *
 * 锚定正文位置，并使淡出与释放顶层同步。节点材料与内容布局由使用方承担。
 */
import { rules, elevation, baseSpace, multiply, token, atom } from '@/style-system'

/** 浮层正文的定位与动效宿主。 */
const body = '[data-plugin~="popover-body"]'

/** 正文与锚点之间的距离档位，默认 md，可缩小为 sm 或增大为 lg。 */
const gap = token('md', { name: 'popover-gap', address: body, cases: { 'popover-small-gap': 'sm', 'popover-large-gap': 'lg' } })

/** 正文相对锚点的方向，默认 top，横向放置时沿行内轴翻转。 */
const placement = token('top', { name: 'popover-placement', address: body })

/** 正文的显隐时长与缓动，允许每个浮层单独配置。 */
const duration = token('160ms', { name: 'uikit-popover-duration', address: body })
const easing = token('ease', { name: 'uikit-popover-easing', address: body })

/**
 * 锚点与浮层的间距档位；省略或 md 使用系统默认距离。
 */
export const popoverAnchorGap = token(multiply(baseSpace, 1 / 2), {
  name: 'popover-anchor-gap',
  address: body,
  state: {
    'popover-small-gap': base => multiply(base, 1 / 2),
    'popover-large-gap': base => multiply(base, 2),
  },
})

// 关闭结束必须隐藏正文，打开时沿用宿主的显示与不透明度。
rules([body, '&:not(:popover-open)'], [
  elevation({ opacity: '0 !important' }),
  { display: 'none !important' },
])
rules([body, '&:popover-open', '@starting-style'], elevation({ opacity: '0 !important' }))

rules(body, {
  'transition-property': 'opacity, display, overlay',
  'transition-duration': atom(duration, { 'reduced-motion': '0s' }),
  'transition-timing-function': easing,
  'transition-behavior': 'allow-discrete',
  'inset': 'auto',
  // 脱流的浮层用四边外距定位，不能受流内间距规则限制。
  'margin': popoverAnchorGap,
  'container-type': 'anchored',
  'position-try-fallbacks': placement({ left: 'flip-inline', right: 'flip-inline' }, 'flip-block'),
  'position-visibility': 'anchors-visible',
})

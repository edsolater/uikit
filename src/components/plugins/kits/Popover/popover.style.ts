/**
 * Popover 的原生定位与开关动效。
 *
 * 锚定正文位置，并使淡出与释放顶层同步。节点材料与内容布局由使用方承担。
 */
import { rules, elevation, stateCondition, isReducedMotion, baseSpace, multiply, token, atom } from '@/style-system'

const isAnchorGapSmall = stateCondition('&[data-anchor-gap="sm"]')
const isAnchorGapLarge = stateCondition('&[data-anchor-gap="lg"]')
const isPlacementLeft = stateCondition('&[data-placement="left"]')
const isPlacementRight = stateCondition('&[data-placement="right"]')
const isClosed = stateCondition('&:not(:popover-open)')
const isOpen = stateCondition('&:popover-open')
const isStarting = stateCondition('@starting-style')

/**
 * 锚点与浮层的间距档位；省略或 md 使用系统默认距离。
 */
export const popoverAnchorGap = token(multiply(baseSpace, 1 / 2), {
  name: 'popover-anchor-gap',
  state: {
    [isAnchorGapSmall]: base => multiply(base, 1 / 2),
    [isAnchorGapLarge]: base => multiply(base, 2),
  },
})

// 关闭结束必须隐藏正文，打开时沿用宿主的显示与不透明度。
rules('[data-plugin~="popover-body"]', [
  elevation({
    opacity: atom('omit', {
      [isClosed]: '0 !important',
      [isOpen]: atom('omit', { [isStarting]: '0 !important' }),
    }),
  }),
  {
    'display': atom('omit', { [isClosed]: 'none !important' }),
    '--uikit-popover-duration': '160ms',
    '--uikit-popover-easing': 'ease',
    'transition-property': 'opacity, display, overlay',
    'transition-duration': atom('var(--uikit-popover-duration)', { [isReducedMotion]: '0s' }),
    'transition-timing-function': 'var(--uikit-popover-easing)',
    'transition-behavior': 'allow-discrete',
    'inset': 'auto',
    // 脱流的浮层用四边外距定位，不能受流内间距规则限制。
    'margin': popoverAnchorGap,
    'container-type': 'anchored',
    'position-try-fallbacks': atom('flip-block', {
      [isPlacementLeft]: 'flip-inline',
      [isPlacementRight]: 'flip-inline',
    }),
    'position-visibility': 'anchors-visible',
  },
])

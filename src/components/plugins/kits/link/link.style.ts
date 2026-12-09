/**
 * 链接的可辨识状态。
 *
 * 为悬停和键盘焦点提供反馈。
 *
 * 导航反馈无需额外卡片皮肤。
 */
import {
  rules,
  stateCondition,
  token,
  brandColorTheme,
  oklch,
  add,
} from '@/style-system'
const decoration = token('none', {
  name: 'link-decoration',
  state: [
    ['hover', 'underline'],
    [stateCondition('&:focus-visible'), 'underline'],
  ],
})
rules('.Link', {
  'cursor': 'pointer',
  'color': token(() => brandColorTheme, {
    name: 'link-content-color',
    state: [
      [
        'hover',
        oklch(brandColorTheme, {
          lightness: current => add(current, -0.04),
          chroma: current => add(current, 0.01),
        }),
      ],
    ],
  }),
  'text-decoration': decoration,
  'text-underline-offset': '.2em',
})

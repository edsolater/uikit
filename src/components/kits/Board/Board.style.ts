/**
 * Board 的网格布局和面板样式。
 *
 * 材质决定背景、边框和阴影，尺寸决定内边距、间距和圆角。
 *
 * 上层组件可以复用面板边框，再按消息类型调整边框颜色。
 */
import { componentName } from './Board.prop'
import {
  rules,
  token,
  stateCondition,
  color,
  colorMix,
  surfaceColorTheme,
  boundaryColorTheme,
  baseBorderWidth,
  baseSpace,
  baseRadius,
  baseShadow,
  baseShadowSmall,
  multiply,
} from '@/style-system'
import { joinTokens } from '@/style-system/pieces/token-factory/list'
const soft = stateCondition('&[data-variant="soft"]')
const solid = stateCondition('&[data-variant="solid"]')
const boardLineColor = color({
  base: boundaryColorTheme,
  alpha: alpha => multiply(alpha, 0.5),
})
const background = token(colorMix([surfaceColorTheme, 0.78], 'transparent'), {
  name: 'board-background',
  state: [
    [soft, colorMix([surfaceColorTheme, 0.58], 'transparent')],
    [solid, surfaceColorTheme],
  ],
})
/** 面板边框，供消息面板等组件调整颜色。 */
export const boardBorder = token(
  joinTokens([
    baseBorderWidth,
    'solid',
    colorMix([boardLineColor, 0.72], 'transparent'),
  ], 'in-sequence'),
  {
    name: 'board-border',
    state: [
      [
        soft,
        joinTokens([
          baseBorderWidth,
          'solid',
          colorMix([boardLineColor, 0.48], 'transparent'),
        ], 'in-sequence'),
      ],
      [solid, joinTokens([baseBorderWidth, 'solid', boardLineColor], 'in-sequence')],
    ],
  },
)
const shadow = token(() => baseShadow, {
  name: 'board-shadow',
  state: [[soft, baseShadowSmall]],
})
const padding = token(multiply(baseSpace, 3), {
  name: 'board-padding',
  state: {
    small: multiply(baseSpace, 1.5),
    large: multiply(baseSpace, 4),
    xlarge: multiply(baseSpace, 6),
  },
})
const gap = token(multiply(baseSpace, 2), {
  name: 'board-gap',
  state: {
    small: baseSpace,
    large: multiply(baseSpace, 3),
    xlarge: multiply(baseSpace, 4),
  },
})
const radius = token(multiply(baseRadius, 3), {
  name: 'board-radius',
  state: { small: multiply(baseRadius, 2) },
})
rules(`.${componentName}`, {
  'display': 'grid',
  gap,
  padding,
  'border': boardBorder,
  'border-radius': radius,
  background,
  'box-shadow': shadow,
  'backdrop-filter': 'saturate(1.12) brightness(1.03)',
})

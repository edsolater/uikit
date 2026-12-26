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
  elevation,
  space,
  contentLayout,
  boundary,
  paint,
  atom,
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
const isSoft = stateCondition('&[data-variant="soft"]')
const isSolid = stateCondition('&[data-variant="solid"]')
const boardLineColor = color({
  base: boundaryColorTheme,
  alpha: alpha => multiply(alpha, 0.5),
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
    state: {
      [isSoft]: joinTokens([
          baseBorderWidth,
          'solid',
          colorMix([boardLineColor, 0.48], 'transparent'),
        ], 'in-sequence'),
      [isSolid]: joinTokens([baseBorderWidth, 'solid', boardLineColor], 'in-sequence'),
    },
  },
)

rules(`.${componentName}`, [
  elevation({ shadow: atom(baseShadow, { [isSoft]: baseShadowSmall }) }),
  space({ padding: atom(3, { small: 1.5, large: 4, xlarge: 6 }) }),
  contentLayout({
    display: 'grid',
    gap: atom(multiply(baseSpace, 2), {
      small: baseSpace,
      large: multiply(baseSpace, 3),
      xlarge: multiply(baseSpace, 4),
    }),
  }),
  boundary({
    border: boardBorder,
    radius: atom(multiply(baseRadius, 3), { small: multiply(baseRadius, 2) }),
  }),
  paint({
    bg: atom(colorMix([surfaceColorTheme, 0.78], 'transparent'), {
      [isSoft]: colorMix([surfaceColorTheme, 0.58], 'transparent'),
      [isSolid]: surfaceColorTheme,
    }),
  }),
  { 'backdrop-filter': 'saturate(1.12) brightness(1.03)' },
])

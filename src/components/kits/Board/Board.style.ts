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
  joinTokens,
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

/** 当前承载根的材质，默认半透明，soft 更轻，solid 为实体背景。 */
const boardMaterial = token('normal', { name: 'board-material', address: `.${componentName}` })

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
      [boardMaterial]: {
        soft: joinTokens([
          baseBorderWidth,
          'solid',
          colorMix([boardLineColor, 0.48], 'transparent'),
        ], 'in-sequence'),
        solid: joinTokens([baseBorderWidth, 'solid', boardLineColor], 'in-sequence'),
      },
    },
  },
)

rules(`.${componentName}`, [
  elevation({ shadow: boardMaterial({ soft: baseShadowSmall }, baseShadow) }),
  space({
    padding: atom(multiply(baseSpace, 3), {
      small: multiply(baseSpace, 1.5),
      large: multiply(baseSpace, 4),
      xlarge: multiply(baseSpace, 6),
    }),
  }),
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
    bg: boardMaterial({
      soft: colorMix([surfaceColorTheme, 0.58], 'transparent'),
      solid: surfaceColorTheme,
    }, colorMix([surfaceColorTheme, 0.78], 'transparent')),
  }),
  { 'backdrop-filter': 'saturate(1.12) brightness(1.03)' },
])

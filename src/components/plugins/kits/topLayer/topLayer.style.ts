/** 提升容器和锚点的共享视觉。 */
import { rules, elevation, space, boundary, paint, token, boundaryColorTheme } from '@/style-system'

export const topLayerShadow = token('0 16px 32px rgb(0 0 0 / 18%)', {
  name: 'top-layer-shadow',
  address: ':root',
})

rules(
  ['@layer reset', ':where(.top-layer)'],
  [
    space({ padding: '0' }),
    boundary({ border: 0 }),
    paint({ fg: 'inherit', bg: 'transparent' }),
  ],
)
rules(['@layer uikit', '.top-layer'], elevation({ shadow: topLayerShadow }))
rules(['@layer uikit', '.top-layer-anchor'], { 'pointer-events': 'none' })
rules(
  ['@layer uikit', '.top-layer-anchor', '&::after'],
  [
    boundary({
      borderWidth: '2px',
      borderStyle: 'dashed',
      borderColor: boundaryColorTheme,
      borderShape: 'inherit',
      radius: 'inherit',
      cornerShape: 'inherit',
    }),
    {
      'content': '""',
      'position': 'absolute',
      'inset': 0,
      'pointer-events': 'none',
    },
  ],
)

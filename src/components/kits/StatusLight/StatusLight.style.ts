/** 绘制状态灯的实心圆点与可选光晕。 */
import {
  rules,
  elevation,
  size,
  atom,
  token,
  boundary,
  paint,
  colorMix,
  goodColorTheme,
  neutralColor,
  surfaceColorTheme,
} from '@/style-system'
import { componentName } from './StatusLight.prop'

/** 当前状态灯的布尔值为 true 时点亮，其他状态默认熄灭。 */
const lightOn = token(0, { name: 'lightOn', address: `.${componentName}` })
/** 当前状态灯需要显示光晕时为 1，灯芯颜色可独立指定。 */
const lightGlow = token(0, { name: 'lightGlow', address: `.${componentName}` })

rules(`.${componentName}`, [
  elevation({
    shadow: atom('none', { lightGlow: '0 0 0.5em 0.14em color-mix(in oklab, currentColor 36%, transparent)' }),
  }),
  size({ inlineSize: '0.5em', blockSize: '0.5em' }),
  boundary({ radius: '50%' }),
  paint({
    fg: atom(colorMix([neutralColor, 0.55], surfaceColorTheme), { lightOn: goodColorTheme }),
    bg: 'currentColor',
  }),
  {
    'display': 'inline-block',
    'flex-shrink': 0,
    'vertical-align': '0.1em',
  },
])

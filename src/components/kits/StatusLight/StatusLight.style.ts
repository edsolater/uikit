/** 绘制状态灯的实心圆点与可选光晕。 */
import {
  rules,
  elevation,
  size,
  atom,
  stateCondition,
  boundary,
  paint,
  colorMix,
  goodColorTheme,
  neutralColor,
  surfaceColorTheme,
} from '@/style-system'
import { componentName } from './StatusLight.prop'

/** 点亮时改变灯色，光晕可以单独开启。 */
const isOn = stateCondition('&[data-on]')
const isGlowing = stateCondition('&[data-glow]')

rules(`.${componentName}`, [
  elevation({
    shadow: atom('omit', { [isGlowing]: '0 0 0.5em 0.14em color-mix(in oklab, currentColor 36%, transparent)' }),
  }),
  size({ inlineSize: '0.5em', blockSize: '0.5em' }),
  boundary({ radius: '50%' }),
  paint({
    fg: atom(colorMix([neutralColor, 0.55], surfaceColorTheme), { [isOn]: goodColorTheme }),
    bg: 'currentColor',
  }),
  {
    'display': 'inline-block',
    'flex-shrink': 0,
    'vertical-align': '0.1em',
  },
])

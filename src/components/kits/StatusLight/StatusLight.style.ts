/** 绘制状态灯的实心圆点与可选光晕。 */
import { colorMix, goodColorTheme, neutralColor, rules, surfaceColorTheme } from '@/style-system'
import { componentName } from './StatusLight.prop'

rules(`.${componentName}`, {
  'display': 'inline-block',
  'inline-size': '0.5em',
  'block-size': '0.5em',
  'flex-shrink': 0,
  'vertical-align': '0.1em',
  'border-radius': '50%',
  'color': colorMix([neutralColor, 0.55], surfaceColorTheme),
  'background-color': 'currentColor',
})

rules(`.${componentName}[data-on]`, { color: goodColorTheme })
rules(`.${componentName}[data-glow]`, {
  'box-shadow': '0 0 0.5em 0.14em color-mix(in oklab, currentColor 36%, transparent)',
})

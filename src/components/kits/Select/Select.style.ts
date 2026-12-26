/**
 * Select 的原生选择框基础样式。
 *
 * 统一选择框的宽度、字体、内边距与主题边界材料。
 *
 * 保持表单控件的共同视觉尺度，并沿用浏览器的选择交互。
 */
import { componentName } from './Select.prop'
import {
  rules,
  elevation,
  size,
  space,
  boundary,
  paint,
  clickable,
  baseRadius,
  baseBorderWidth,
  contentColorTheme,
  surfaceColorTheme,
  boundaryColorTheme,
  multiply,
  atom,
  token,
  stateCondition,
  accentColorTheme,
  colorMix,
  baseOpacity,
} from '@/style-system'

const isPickerSupported = stateCondition('@supports (appearance: base-select)')
const selectOpacity = token(baseOpacity, {
  name: 'select-opacity',
  address: `.${componentName}`,
})

rules(`.${componentName}`, [
  elevation({ opacity: selectOpacity }),
  size({ width: '100%', minWidth: '0', minHeight: '2.25em' }),
  space({ margin: 0.5, padding: 1 }),
  boundary({
    border: [baseBorderWidth, 'solid', boundaryColorTheme],
    radius: multiply(baseRadius, 2),
  }),
  paint({ fg: contentColorTheme, bg: surfaceColorTheme }),
  clickable({ focusColor: accentColorTheme }),
  { appearance: atom('auto', { [isPickerSupported]: 'base-select' }) },
])

/** 选择面板属于 Select 的原生部分，不影响其他选择框。 */
rules(
  [isPickerSupported, `.${componentName}::picker(select)`],
  [
    boundary({
      border: [baseBorderWidth, 'solid', boundaryColorTheme],
      radius: multiply(baseRadius, 2),
    }),
    paint({ fg: contentColorTheme, bg: surfaceColorTheme }),
    { appearance: 'base-select' },
  ],
)
const isChecked = stateCondition('&:checked')
rules('.Select-option', [
  space({ padding: '0.5em 0.75em' }),
  paint({
    bg: atom('transparent', {
      [isChecked]: colorMix([accentColorTheme, 0.16], 'transparent'),
    }),
  }),
])

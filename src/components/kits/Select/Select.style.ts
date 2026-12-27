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
  conditionToken,
  accentColorTheme,
  colorMix,
  controlOpacity,
} from '@/style-system'

const isPickerSupported = stateCondition('@supports (appearance: base-select)')
/** 浏览器支持原生可定制选择面板时，选择框也启用 base-select 外观。 */
const pickerSupported = conditionToken(isPickerSupported, 'pickerSupported')
const selectOpacity = token(controlOpacity, {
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
  { appearance: atom('auto', { pickerSupported: 'base-select' }) },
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
/** 当前原生选项被选中时为 1，切换选项后恢复 0。 */
const optionChecked = conditionToken(stateCondition('&:checked'), 'optionChecked')
rules('.Select-option', [
  space({ padding: '0.5em 0.75em' }),
  paint({
    bg: atom('transparent', {
      optionChecked: colorMix([accentColorTheme, 0.16], 'transparent'),
    }),
  }),
])

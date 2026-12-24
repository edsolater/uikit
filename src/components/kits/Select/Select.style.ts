/**
 * Select 的原生选择框基础样式。
 *
 * 统一选择框的宽度、字体、内边距与主题边界材料。
 *
 * 保持表单控件的共同视觉尺度，并沿用浏览器的选择交互。
 */
import { componentName } from './Select.prop'
import {
  margin,
  rules,
  baseSpace,
  baseRadius,
  baseBorderWidth,
  contentColorTheme,
  surfaceColorTheme,
  boundaryColorTheme,
  multiply,
  boundary,
  token,
  stateCondition,
  accentColorTheme,
  colorMix,
  baseOpacity,
} from '@/style-system'
import { focusOutline, focusOffset } from '@/style-system/pieces/tokens/focus'

const isChecked = stateCondition('&:checked')
const isPickerSupported = stateCondition('@supports (appearance: base-select)')
rules(`.${componentName}`, [
  margin(0.5),
  {
    'width': '100%',
    'min-width': '0',
    'padding': baseSpace,
    'color': contentColorTheme,
    'background': surfaceColorTheme,
    'min-height': '2.25em',
    'outline': focusOutline(accentColorTheme),
    'outline-offset': focusOffset,
    'cursor': token('pointer', { name: 'select-cursor', state: { disabled: 'not-allowed' } }),
    'opacity': token(baseOpacity, { name: 'select-opacity', address: `.${componentName}` }),
    'appearance': token('auto', { name: 'select-appearance', state: { [isPickerSupported]: 'base-select' } }),
  },
  boundary({
    border: [baseBorderWidth, 'solid', boundaryColorTheme],
    radius: multiply(baseRadius, 2),
  }),
])

/** 选择面板属于 Select 的原生部分，不影响其他选择框。 */
rules(
  [isPickerSupported, `.${componentName}::picker(select)`],
  [
    {
      appearance: 'base-select',
      background: surfaceColorTheme,
      color: contentColorTheme,
    },
    boundary({
      border: [baseBorderWidth, 'solid', boundaryColorTheme],
      radius: multiply(baseRadius, 2),
    }),
  ],
)
rules('.Select-option', {
  padding: '0.5em 0.75em',
  background: token('transparent', {
    name: 'select-option-background',
    state: { [isChecked]: colorMix([accentColorTheme, 0.16], 'transparent') },
  }),
})

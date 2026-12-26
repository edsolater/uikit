/**
 * Input 的单行编辑材料与反馈样式。
 *
 * 组合默认尺寸、主题颜色、边界以及焦点和有效性状态。
 *
 * 让各处单行输入共享一致的编辑反馈，字段关联仍由组件负责。
 */
import { componentName } from './Input.prop'
import {
  rules,
  elevation,
  size,
  space,
  boundary,
  paint,
  createNewTokenGenerator,
  stateCondition,
  colorMix,
  multiply,
  surfaceColorTheme,
  contentColorTheme,
  brandColorTheme,
  badColorTheme,
  baseSpace,
  baseRadius,
  baseBorderWidth,
  controlSize,
  motionDuration,
  motionEasing,
  baseOpacity,
} from '@/style-system'
import { shadowValue } from '@/style-system/pieces/token-factory/shadow'
import { transitionValue } from '@/style-system/pieces/token-factory/transition'

const inputAddress = ['@layer uikit', `.${componentName}`]
const inputToken = createNewTokenGenerator({
  prefixName: 'input',
  address: inputAddress,
})
const isHoveredAndEnabled = stateCondition('&:hover:not(:disabled)')
const isHoveredAndValid = stateCondition(
  '&:hover:not(:disabled, [data-status~="invalid"])',
)
const isInvalid = stateCondition('&[data-status~="invalid"]')
const isInvalidAndFocusVisible = stateCondition('&[data-status~="invalid"]:focus-visible')

export const inputMinHeight = inputToken(multiply(controlSize, 5 / 6))
export const inputPaddingInline = inputToken(() => baseSpace)
/** 单行编辑区域的纵向留白，由 Input 自身提供。 */
export const inputPaddingBlock = inputToken('0.5em')
export const inputRadius = inputToken(multiply(baseRadius, 2))
export const inputBorderWidth = inputToken(baseBorderWidth)
export const inputBackgroundColor = inputToken(
  colorMix([contentColorTheme, 0.03], surfaceColorTheme),
  {
    state: {
      [isHoveredAndEnabled]: surfaceColorTheme,
      focus: surfaceColorTheme,
      disabled: colorMix([contentColorTheme, 0.05], 'transparent'),
    },
  },
)
export const inputContentColor = inputToken(() => contentColorTheme, {
  state: { disabled: colorMix([contentColorTheme, 0.45], 'transparent') },
})
export const inputPlaceholderColor = inputToken(
  colorMix([contentColorTheme, 0.55], 'transparent'),
  {
    state: { disabled: colorMix([contentColorTheme, 0.45], 'transparent') },
  },
)
export const inputBorderColor = inputToken(
  colorMix([contentColorTheme, 0.18], 'transparent'),
  {
    state: {
      [isHoveredAndValid]: colorMix([contentColorTheme, 0.35], 'transparent'),
      focus: brandColorTheme,
      disabled: colorMix([contentColorTheme, 0.12], 'transparent'),
      [isInvalid]: badColorTheme,
    },
  },
)
export const inputFocusShadow = inputToken('none', {
  state: {
    focus: shadowValue({
        x: 0,
        y: 0,
        spread: '0.2em',
        color: colorMix([brandColorTheme, 0.25], 'transparent'),
      }),
    [isInvalidAndFocusVisible]: shadowValue({
        x: 0,
        y: 0,
        spread: '0.2em',
        color: colorMix([badColorTheme, 0.25], 'transparent'),
      }),
  },
})
export const inputCursor = inputToken('inherit', {
  state: { disabled: 'not-allowed' },
})
/** 禁用状态的整体淡化不依赖原生标签的全局皮肤。 */
export const inputOpacity = inputToken(baseOpacity)

rules(inputAddress, [
  elevation({ shadow: inputFocusShadow, opacity: inputOpacity }),
  size({ width: '100%', minHeight: inputMinHeight }),
  space({ margin: 0.5, padding: { inline: inputPaddingInline, block: inputPaddingBlock } }),
  boundary({
    border: [inputBorderWidth, 'solid', inputBorderColor],
    radius: inputRadius,
    outline: { value: 'none' },
  }),
  paint({ fg: inputContentColor, bg: inputBackgroundColor }),
  {
    'cursor': inputCursor,
    'caret-color': brandColorTheme,
    'transition': transitionValue(
      ['border-color', multiply(motionDuration, 2 / 3), motionEasing],
      ['box-shadow', multiply(motionDuration, 2 / 3), motionEasing],
      ['background-color', multiply(motionDuration, 2 / 3), motionEasing],
      ['color', multiply(motionDuration, 2 / 3), motionEasing],
    ),
  },
])
rules(['@layer uikit', `.${componentName}`, '&::placeholder'], paint({ fg: inputPlaceholderColor }))

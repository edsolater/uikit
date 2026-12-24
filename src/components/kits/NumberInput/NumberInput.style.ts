/**
 * NumberInput 的数字编辑与背景调值样式。
 *
 * 根节点负责边界、焦点反馈、禁用与范围填充，真实输入负责文字和光标。
 *
 * 按 UIKit 主题变化，并把运行时拖动比例限制在本实例。
 */
import {
  margin,
  baseBorderWidth, baseRadius, baseSpace, boundary, brandColorTheme, colorMix,
  contentColorTheme, controlSize, createJSSContent, multiply, rules, stateCondition, surfaceColorTheme,
  token,
} from '@/style-system'

/** 根标记将样式限定在 UIKit 的组件实例。 */
const root = '[data-uikit-number-input]'
/** 根与输入分别登记自己的声明。 */
const rootAddress = ['@layer uikit', root]
/** 组件的实际原生输入。 */
const editorAddress = [...rootAddress, '> .NumberInput-editor']
/** 开启调值时显示进度填充。 */
const isSliderEnabled = stateCondition('&[data-number-slider="true"]:not([data-number-disabled="true"])')
/** 在整个控件包含焦点时高亮外边界。 */
const isFocused = stateCondition('&:focus-within:not([data-number-disabled="true"])')
/** 组件禁用状态。 */
const isDisabled = stateCondition('&[data-number-disabled="true"]')
/** 定位框开启时保留正常几何，隐藏数字和光标。 */
const isStructureViewOpen = stateCondition('body:has(.StructureViewOverlay:popover-open) &')

const isCompact = stateCondition('&[data-number-size="compact"]')
const isFluid = stateCondition('&[data-number-size="fluid"]')
const isNegative = stateCondition('&[data-number-negative="true"]')

/** 控件横向占位。 */
export const numberInputWidth = token('11.25rem', {
  name: 'number-input-width',
  state: {
    [isCompact]: '6.875rem',
    [isFluid]: '100%',
  },
})
/** 与 UIKit 单行控件共用的行高依据。 */
export const numberInputMinHeight = token(multiply(controlSize, 5 / 6), { name: 'number-input-min-height' })
/** 数字文字与外边界之间的横向留白。 */
export const numberInputPaddingInline = token(() => baseSpace, { name: 'number-input-padding-inline' })
/** 根边界的圆角。 */
export const numberInputRadius = token(multiply(baseRadius, 2), { name: 'number-input-radius' })
/** 普通、焦点和禁用态的底色。 */
export const numberInputBackground = token(colorMix([contentColorTheme, 0.03], surfaceColorTheme), {
  name: 'number-input-background',
  state: {
    [isFocused]: surfaceColorTheme,
    [isDisabled]: colorMix([contentColorTheme, 0.05], surfaceColorTheme),
  },
})
/** 统一反馈所在的边界颜色。 */
export const numberInputBorderColor = token(colorMix([contentColorTheme, 0.18], 'transparent'), {
  name: 'number-input-border-color',
  state: {
    [isFocused]: brandColorTheme,
    [isDisabled]: colorMix([contentColorTheme, 0.12], 'transparent'),
  },
})
/** 已覆盖范围的填色在获得焦点时使用品牌色。 */
export const numberInputFillColor = token(colorMix([contentColorTheme, 0.1], 'transparent'), {
  name: 'number-input-fill-color',
  state: { [isFocused]: colorMix([brandColorTheme, 0.2], 'transparent') },
})

/** 负数范围从右端开始。 */
const fillDirection = token('to right', {
  name: 'number-input-fill-direction',
  state: { [isNegative]: 'to left' },
})
/** 交互进度由组件直传，主题材料由 Token 解释。 */
const fillGradient = createJSSContent(
  resolve => `linear-gradient(${resolve(fillDirection)}, ${resolve(numberInputFillColor)} var(--number-input-progress, 0%), transparent 0)`,
  [fillDirection, numberInputFillColor],
)
/** 仅在可拖动模式展示填充。 */
const backgroundImage = token('none', { name: 'number-input-background-image', state: { [isSliderEnabled]: fillGradient } })

rules(rootAddress, [
  margin(0.5),
  {
    display: 'grid',
    'min-width': '0',
    'max-width': '100%',
    width: numberInputWidth,
    'background-color': numberInputBackground,
    'background-image': backgroundImage,
    'touch-action': token('auto', { name: 'number-input-touch-action', state: { [isSliderEnabled]: 'none' } }),
  },
  boundary({ border: [baseBorderWidth, 'solid', numberInputBorderColor], radius: numberInputRadius }),
])

/** 原生文本在禁用和结构查看时分别弱化与隐藏。 */
export const numberInputContentColor = token(() => contentColorTheme, {
  name: 'number-input-content-color',
  state: {
    disabled: colorMix([contentColorTheme, 0.45], 'transparent'),
    [isStructureViewOpen]: 'transparent',
  },
})
/** 编辑光标保持低于正文的对比度。 */
export const numberInputCaretColor = token(colorMix([contentColorTheme, 0.5], 'transparent'), {
  name: 'number-input-caret-color',
  state: { [isStructureViewOpen]: 'transparent' },
})

rules(editorAddress, {
  'min-width': '0',
  'min-height': numberInputMinHeight,
  width: '100%',
  'field-sizing': 'fixed',
  appearance: 'auto',
  color: numberInputContentColor,
  'caret-color': numberInputCaretColor,
  background: 'transparent',
  'padding-inline': numberInputPaddingInline,
  'padding-block': '0.5em',
  border: '0',
  cursor: token('text', { name: 'number-input-editor-cursor', state: { disabled: 'not-allowed' } }),
})

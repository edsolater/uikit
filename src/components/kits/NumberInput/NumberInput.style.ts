/**
 * NumberInput 的数字编辑与背景调值样式。
 *
 * 根节点负责边界、焦点反馈、禁用与范围填充，真实输入负责文字和光标。
 *
 * 按 UIKit 主题变化，并把运行时拖动比例限制在本实例。
 */
import {
  baseBorderWidth, baseRadius, baseSpace, boundary, brandColorTheme, colorMix,
  contentColorTheme, controlSize, multiply, rules, stateCondition, surfaceColorTheme,
  token,
} from '@/style-system'

/** 根标记将样式限定在 UIKit 的组件实例。 */
const root = '[data-uikit-number-input]'
/** 根与输入分别登记自己的声明。 */
const rootAddress = ['@layer uikit', root]
/** 组件的实际原生输入。 */
const editorAddress = [...rootAddress, '> .NumberInput-editor']
/** 开启调值时显示进度填充。 */
const slider = stateCondition('&[data-number-slider="true"]:not([data-number-disabled="true"])')
/** 在整个控件包含焦点时高亮外边界。 */
const focused = stateCondition('&:focus-within:not([data-number-disabled="true"])')
/** 组件禁用状态。 */
const disabled = stateCondition('&[data-number-disabled="true"]')
/** 定位框开启时保留正常几何，隐藏数字和光标。 */
const structureView = stateCondition('body:has(.StructureViewOverlay:popover-open) &')

/** 控件横向占位。 */
export const numberInputWidth = token('11.25rem', {
  name: 'number-input-width',
  state: [
    [stateCondition('&[data-number-size="compact"]'), '6.875rem'],
    [stateCondition('&[data-number-size="fluid"]'), '100%'],
  ],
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
  state: [
    [focused, surfaceColorTheme],
    [disabled, colorMix([contentColorTheme, 0.05], surfaceColorTheme)],
  ],
})
/** 统一反馈所在的边界颜色。 */
export const numberInputBorderColor = token(colorMix([contentColorTheme, 0.18], 'transparent'), {
  name: 'number-input-border-color',
  state: [
    [focused, brandColorTheme],
    [disabled, colorMix([contentColorTheme, 0.12], 'transparent')],
  ],
})
/** 已覆盖范围的填色在获得焦点时使用品牌色。 */
export const numberInputFillColor = token(colorMix([contentColorTheme, 0.1], 'transparent'), {
  name: 'number-input-fill-color',
  state: [[focused, colorMix([brandColorTheme, 0.2], 'transparent')]],
})

/** 负数范围从右端开始。 */
const fillDirection = token('to right', {
  name: 'number-input-fill-direction',
  state: [[stateCondition('&[data-number-negative="true"]'), 'to left']],
})
/** 交互进度由组件直传，主题材料由 Token 解释。 */
const fillGradient = token([fillDirection, numberInputFillColor], {
  toCSSString: ([direction, color], resolve) =>
    `linear-gradient(${resolve(direction)}, ${resolve(color)} var(--number-input-progress, 0%), transparent 0)`,
})
/** 仅在可拖动模式展示填充。 */
const backgroundImage = token('none', { name: 'number-input-background-image', state: [[slider, fillGradient]] })

rules(rootAddress, [
  {
    display: 'grid',
    'box-sizing': 'border-box',
    'min-width': '0',
    'max-width': '100%',
    width: numberInputWidth,
    'background-color': numberInputBackground,
    'background-image': backgroundImage,
    'touch-action': token('auto', { name: 'number-input-touch-action', state: [[slider, 'none']] }),
  },
  boundary({ border: [baseBorderWidth, 'solid', numberInputBorderColor], radius: numberInputRadius }),
])

/** 原生文本在禁用和结构查看时分别弱化与隐藏。 */
export const numberInputContentColor = token(() => contentColorTheme, {
  name: 'number-input-content-color',
  state: [['disabled', colorMix([contentColorTheme, 0.45], 'transparent')], [structureView, 'transparent']],
})
/** 编辑光标保持低于正文的对比度。 */
export const numberInputCaretColor = token(colorMix([contentColorTheme, 0.5], 'transparent'), {
  name: 'number-input-caret-color',
  state: [[structureView, 'transparent']],
})

rules(editorAddress, {
  'box-sizing': 'border-box',
  'min-width': '0',
  'min-height': numberInputMinHeight,
  width: '100%',
  'field-sizing': 'fixed',
  appearance: 'auto',
  'font-size': '1rem',
  'font-family': 'inherit',
  color: numberInputContentColor,
  'caret-color': numberInputCaretColor,
  background: 'transparent',
  'padding-inline': numberInputPaddingInline,
  border: '0',
  outline: 'none',
  cursor: token('text', { name: 'number-input-editor-cursor', state: { disabled: 'not-allowed' } }),
})

/**
 * NumberInput 的数字编辑与背景调值样式。
 *
 * 根节点负责边界、焦点反馈、禁用与范围填充，真实输入负责文字和光标。
 *
 * 按 UIKit 主题变化，并把运行时拖动比例限制在本实例。
 */
import {
  rules,
  size,
  space,
  contentLayout,
  boundary,
  paint,
  atom,
  baseBorderWidth,
  baseRadius,
  baseSpace,
  brandColorTheme,
  colorMix,
  contentColorTheme,
  controlSize,
  createJSSContent,
  multiply,
  surfaceColorTheme,
  token,
} from '@/style-system'

/** 根标记将样式限定在 UIKit 的组件实例。 */
const root = '[data-uikit-number-input]'
/** 根与输入分别登记自己的声明。 */
const rootAddress = ['@layer uikit', root]
/** 组件的实际原生输入。 */
const editorAddress = [...rootAddress, '> .NumberInput-editor']
/** 数字框根的宽度档位，默认 standard，compact 紧凑，fluid 填满可用宽度。 */
const numberSize = token('standard', {
  name: 'number-input-size',
  address: rootAddress,
  cases: ['compact', 'fluid'],
})
/** 根节点开启背景调值时为 1，关闭时为 0。禁用时不显示填充。 */
const numberSlider = token(0, { name: 'numberSlider', address: rootAddress })
/** 根节点处于负数模式时为 1，从右侧起算填充。 */
const negative = token(0, { name: 'negative', address: rootAddress })
/** 当前调值范围内的填充比例，关闭调值时撤销实例覆盖。 */
const progress = token('0%', { name: 'number-input-progress', address: rootAddress })

/** 控件横向占位。 */
export const numberInputWidth = token('11.25rem', {
  name: 'number-input-width',
  state: {
    compact: '6.875rem',
    fluid: '100%',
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
    focusWithin: surfaceColorTheme,
    disabled: colorMix([contentColorTheme, 0.05], surfaceColorTheme),
  },
})
/** 统一反馈所在的边界颜色。 */
export const numberInputBorderColor = token(colorMix([contentColorTheme, 0.18], 'transparent'), {
  name: 'number-input-border-color',
  state: {
    focusWithin: brandColorTheme,
    disabled: colorMix([contentColorTheme, 0.12], 'transparent'),
  },
})
/** 已覆盖范围的填色在获得焦点时使用品牌色。 */
export const numberInputFillColor = token(colorMix([contentColorTheme, 0.1], 'transparent'), {
  name: 'number-input-fill-color',
  state: { focusWithin: colorMix([brandColorTheme, 0.2], 'transparent') },
})

/** 负数范围从右端开始。独立切换方向，避免在负数条件下重新发布填色。 */
const fillDirection = token('to right', {
  name: 'number-input-fill-direction',
  state: { negative: 'to left' },
})
/** 交互进度由组件直传，主题材料由 Token 解释。 */
const fillGradient = createJSSContent(
  resolve => `linear-gradient(${resolve(fillDirection)}, ${resolve(numberInputFillColor)} ${resolve(progress)}, transparent 0)`,
  [fillDirection, numberInputFillColor, progress],
)

rules(rootAddress, [
  size({ width: numberInputWidth, minWidth: '0', maxWidth: '100%' }),
  space({ margin: 0.5 }),
  contentLayout({ display: 'grid' }),
  boundary({ border: [baseBorderWidth, 'solid', numberInputBorderColor], radius: numberInputRadius }),
  paint({ bg: numberInputBackground }),
  {
    'background-image': atom('none', { numberSlider: fillGradient, disabled: 'none' }),
    'touch-action': atom('auto', { numberSlider: 'none', disabled: 'auto' }),
  },
])

/** 原生文本在禁用和结构查看时分别弱化与隐藏。 */
export const numberInputContentColor = token(() => contentColorTheme, {
  name: 'number-input-content-color',
  state: {
    disabled: colorMix([contentColorTheme, 0.45], 'transparent'),
    structureViewOpen: 'transparent',
  },
})
/** 编辑光标保持低于正文的对比度。 */
export const numberInputCaretColor = token(colorMix([contentColorTheme, 0.5], 'transparent'), {
  name: 'number-input-caret-color',
  state: { structureViewOpen: 'transparent' },
})

rules(editorAddress, [
  size({ width: '100%', minWidth: '0', minHeight: numberInputMinHeight }),
  space({ padding: { inline: numberInputPaddingInline, block: '0.5em' } }),
  boundary({ border: '0' }),
  paint({ fg: numberInputContentColor, bg: 'transparent' }),
  {
    'cursor': atom('text', { disabled: 'not-allowed' }),
    'field-sizing': 'fixed',
    'appearance': 'auto',
    'caret-color': numberInputCaretColor,
  },
])

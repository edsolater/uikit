/** 应用根自身的尺寸与默认主题，不通过后代选择器重写子组件。 */
import { stateCondition, rules, token, accentColorTheme, canvasColorTheme, contentColorTheme } from '@/style-system'

const isRootDarkTheme = stateCondition(':root[data-theme="dark"] &')

/** 色彩方案与现有文档根主题来源保持一致，不建立第二套模式状态。 */
export const uikitRootColorScheme = token('light', {
  name: 'uikit-root-color-scheme',
  state: { [isRootDarkTheme]: 'dark' },
})

rules(['@layer uikit', '.UIKitRoot'], {
  'min-block-size': '100svb',
  'color-scheme': uikitRootColorScheme,
  'accent-color': accentColorTheme,
  'color': contentColorTheme,
  'background-color': canvasColorTheme,
  'font-family': 'system-ui, sans-serif',
  'font-synthesis': 'none',
  'text-rendering': 'optimizeLegibility',
  '-webkit-font-smoothing': 'antialiased',
  'text-autospace': 'ideograph-alpha ideograph-numeric',
  'text-spacing-trim': 'trim-start',
})

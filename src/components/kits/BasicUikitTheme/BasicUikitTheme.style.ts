/** 基础主题只拥有自身边界及可自然继承的内容默认值。 */
import { rules, token, stateCondition, accentColorTheme, canvasColorTheme, contentColorTheme } from '@/style-system'

/** 色彩方案与现有文档根主题来源保持一致，不建立第二套模式状态。 */
export const basicUikitThemeColorScheme = token('light', {
  name: 'basic-uikit-theme-color-scheme',
  state: [[stateCondition(':root[data-theme="dark"] &'), 'dark']],
})

rules(['@layer uikit', '.BasicUikitTheme'], {
  'color-scheme': basicUikitThemeColorScheme,
  'accent-color': accentColorTheme,
  'color': contentColorTheme,
  'background-color': canvasColorTheme,
  'font-family': 'system-ui, sans-serif',
  'line-height': 1.5,
  'font-synthesis': 'none',
  'text-rendering': 'optimizeLegibility',
  '-webkit-font-smoothing': 'antialiased',
  'text-autospace': 'ideograph-alpha ideograph-numeric',
  'text-spacing-trim': 'trim-start',
})

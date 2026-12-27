/**
 * InputRange 的原生范围控件样式。
 *
 * 为原生滑块提供整行宽度、可交互高度与当前品牌主题色。
 *
 * 让范围编辑沿用共同控件尺度，同时保留浏览器的原生轨道和滑块行为。
 */
import { componentName } from './InputRange.prop'
import {
  rules,
  elevation,
  size,
  space,
  clickable,
  token,
  brandColorTheme,
  controlSize,
  multiply,
  controlOpacity,
} from '@/style-system'

/** 滑块及其状态变量都归入组件样式层。 */
const address = ['@layer uikit', `.${componentName}`]

/** 每个滑块独立响应禁用和弱化状态。 */
const inputRangeOpacity = token(controlOpacity, { name: 'input-range-opacity', address })

rules(address, [
  elevation({ opacity: inputRangeOpacity }),
  size({ width: '100%', minHeight: multiply(controlSize, 5 / 6) }),
  space({ margin: 0.5 }),
  clickable(),
  { 'accent-color': brandColorTheme },
])

/**
 * Divider 的内容分隔样式。
 *
 * 使用主题边界色和基础线宽绘制原生 hr。
 *
 * 沿正文流为线条留出阅读距离。
 */
import { baseBorderWidth, boundaryColorTheme, margin, rules } from '@/style-system'
import { componentName } from './Divider.prop'

rules(`.${componentName}`, [
  margin(),
  {
    border: 0,
    height: baseBorderWidth,
    'background-color': boundaryColorTheme,
  },
])

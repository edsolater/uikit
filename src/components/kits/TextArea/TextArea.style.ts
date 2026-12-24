/**
 * TextArea 的多行编辑框基础样式。
 *
 * 定义编辑区域的宽度、字体、留白与主题边界材料。
 *
 * 让多行内容具备默认可编辑形态，字段标题与布局由外部组合。
 */
import { componentName } from './TextArea.prop'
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
  accentColorTheme,
  baseOpacity,
} from '@/style-system'
import { focusOutline, focusOffset } from '@/style-system/pieces/tokens/focus'
rules(`.${componentName}`, [
  margin(0.5),
  {
    'width': '100%',
    'min-width': '0',
    'padding': baseSpace,
    'color': contentColorTheme,
    'background': surfaceColorTheme,
    'min-height': '5rem',
    'resize': 'vertical',
    'field-sizing': 'content',
    'overscroll-behavior': 'contain',
    'caret-color': accentColorTheme,
    'outline': focusOutline(accentColorTheme),
    'outline-offset': focusOffset,
    'cursor': token('text', { name: 'text-area-cursor', state: { disabled: 'not-allowed' } }),
    'opacity': token(baseOpacity, { name: 'text-area-opacity', address: `.${componentName}` }),
  },
  boundary({
    border: [baseBorderWidth, 'solid', boundaryColorTheme],
    radius: multiply(baseRadius, 2),
  }),
])

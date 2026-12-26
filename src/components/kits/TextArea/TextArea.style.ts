/**
 * TextArea 的多行编辑框基础样式。
 *
 * 定义编辑区域的宽度、字体、留白与主题边界材料。
 *
 * 让多行内容具备默认可编辑形态，字段标题与布局由外部组合。
 */
import { componentName } from './TextArea.prop'
import {
  rules,
  elevation,
  size,
  space,
  boundary,
  paint,
  atom,
  baseRadius,
  baseBorderWidth,
  contentColorTheme,
  surfaceColorTheme,
  boundaryColorTheme,
  multiply,
  token,
  accentColorTheme,
  baseOpacity,
} from '@/style-system'
import { focusOffset, focusOutline } from '@/style-system/pieces/tokens/focus'

/** 多行编辑框在自己的宿主上响应禁用和弱化状态。 */
const textAreaOpacity = token(baseOpacity, { name: 'text-area-opacity', address: `.${componentName}` })
const textAreaFocusOutline = focusOutline(accentColorTheme)

rules(`.${componentName}`, [
  elevation({ opacity: textAreaOpacity }),
  size({ width: '100%', minWidth: '0', minHeight: '5rem' }),
  space({ margin: 0.5, padding: 1 }),
  boundary({
    border: [baseBorderWidth, 'solid', boundaryColorTheme],
    radius: multiply(baseRadius, 2),
    outline: { value: textAreaFocusOutline, offset: focusOffset },
  }),
  paint({ fg: contentColorTheme, bg: surfaceColorTheme }),
  {
    'cursor': atom('text', { disabled: 'not-allowed' }),
    'resize': 'vertical',
    'field-sizing': 'content',
    'overscroll-behavior': 'contain',
    'caret-color': accentColorTheme,
  },
])

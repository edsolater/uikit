/**
 * Help 的独立帮助入口样式。
 *
 * 绘制圆形问号入口与键盘焦点提示，并沿用所在文字的颜色。
 *
 * 使辅助说明入口可以在字段与其他内容旁直接识别，提示正文由浮层设施呈现。
 */
import { componentName } from './Help.prop'
import { accentColorTheme, rules, token } from '@/style-system'
import { focusOffset, focusOutline } from '@/style-system/pieces/tokens/focus'

/** 帮助入口的操作尺寸，供可选用它的标题预留高度。 */
export const helpSize = token('15px')

rules(`.${componentName}`, {
  'display': 'inline-grid',
  'place-items': 'center',
  'width': helpSize,
  'height': helpSize,
  'padding': 0,
  'flex': 'none',
  'border': '1px solid currentColor',
  'border-radius': '50%',
  'background': 'transparent',
  'color': 'inherit',
  'font-size': '11px',
  'cursor': 'help',
  'outline': focusOutline(accentColorTheme),
  'outline-offset': focusOffset,
})

/**
 * Help 的独立帮助入口样式。
 *
 * 绘制圆形问号入口与键盘焦点提示，并沿用所在文字的颜色。
 *
 * 使辅助说明入口可以在字段与其他内容旁直接识别，提示正文由浮层设施呈现。
 */
import { componentName } from './Help.prop'
import { rules, size, space, contentLayout, boundary, paint, contentText, clickable, accentColorTheme } from '@/style-system'

/** 帮助入口的操作尺寸，供可选用它的标题预留高度。 */
export const helpSize = '15px'

rules(`.${componentName}`, [
  size({ width: helpSize, height: helpSize }),
  space({ padding: '0' }),
  contentLayout({ display: 'inline-grid', placeItems: 'center' }),
  boundary({ border: '1px solid currentColor', radius: '50%' }),
  paint({ fg: 'inherit', bg: 'transparent' }),
  contentText({ fontSize: '11px' }),
  clickable({ cursor: 'help', focusColor: accentColorTheme }),
  { flex: 'none' },
])

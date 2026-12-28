/**
 * 辅助提示正文的紧凑暗色材料。
 *
 * 背景与文字直接绘制在同一个正文节点，定位由 Popover 能力负责。
 *
 * 提示拥有自己的外观，不改写其他浮层的材料。
 */
import {
  rules,
  elevation,
  size,
  space,
  boundary,
  paint,
  contentText,
  baseRadius,
  createNewTokenGenerator,
  multiply,
} from '@/style-system'

const tooltipToken = createNewTokenGenerator({
  prefixName: 'tooltip',
  address: '.Tooltip',
})

export const tooltipBackground = tooltipToken('#1e293b')
export const tooltipContentColor = tooltipToken('#f8fafc')
export const tooltipBorder = tooltipToken('1px solid #334155')
export const tooltipRadius = tooltipToken(multiply(baseRadius, 2))
export const tooltipPadding = tooltipToken('10px 12px')
export const tooltipMaxWidth = tooltipToken('min(320px, calc(100vw - 24px))')
export const tooltipShadow = tooltipToken('0 6px 20px #0f172a26')
export const tooltipFontSize = tooltipToken('13px')
export const tooltipLineHeight = tooltipToken('1.6')

rules('.Tooltip', [
  elevation({ shadow: tooltipShadow }),
  size({ width: 'max-content', maxWidth: tooltipMaxWidth }),
  space({ padding: tooltipPadding }),
  boundary({ border: tooltipBorder, radius: tooltipRadius }),
  paint({ fg: tooltipContentColor, bg: tooltipBackground }),
  contentText({ fontSize: tooltipFontSize, lineHeight: tooltipLineHeight, whiteSpace: 'normal' }),
])

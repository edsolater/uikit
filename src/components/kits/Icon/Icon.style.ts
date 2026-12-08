/** 图标外壳参与所属排版，内部 SVG 负责绘制。 */
import { rules, token } from '@/style-system'

/** 以 24px 为分界，先取得 16–24px 的基础档，再叠加 8px 一档的增量。 */
const iconSize = token(
  'calc(clamp(16px, round(nearest, 1em, 4px), 24px) + round(nearest, max(0px, 1em - 24px), 8px))',
  { name: 'icon-size' },
)

rules('.Icon', {
  // 黑魔法：读取最近的排版领域。Text、Heading 内为行内块，无变量或经 Flex、Grid 重置时为块级。
  'display': 'var(--special-variable, block)',
  'vertical-align': 'middle',
})

rules('.Icon > svg', {
  'display': 'block',
  'inline-size': iconSize,
  'block-size': iconSize,
})

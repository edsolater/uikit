/** 图标外壳参与所属排版，内部 SVG 负责绘制。 */
import { rules } from '@/style-system'

rules('.Icon', {
  // 黑魔法：读取最近的排版领域。Text、Title 内为行内块，无变量或经 Flex、Grid 重置时为块级。
  display: 'var(--special-variable, block)',
})

rules('.Icon > svg', { display: 'block' })

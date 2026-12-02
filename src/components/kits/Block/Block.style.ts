/**
 * Block 的结构边界样式。
 *
 * 裁切触及承载节点块首尾的子内容外边距。
 *
 * 实际容器继续决定布局和外观。
 */
import { rules } from '@/style-system'

rules(['@layer uikit', '.Block'], {
  'margin-trim': 'block',
})

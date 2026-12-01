/**
 * Block 的区域边界样式。
 *
 * 收住块方向首尾外边距，隔离叠放关系，并作为内部绝对定位的参照。
 *
 * 区域不预设排列、尺寸、留白或皮肤，也不隐含离屏渲染策略。
 */
import { rules } from '@/style-system'

rules(['@layer uikit', '.Block'], {
  'position': 'relative',
  'margin-trim': 'block',
  'isolation': 'isolate',
})

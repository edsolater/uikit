/** 示例选择让标签组填满分区，长内容由示例的插槽滚动。 */
import { rules } from '@/style-system'

rules('.report-tabs.Tabs', {
  'margin': 0,
  'block-size': '100%',
  'grid-template-rows': 'auto minmax(0, 1fr)',
  'grid-template-columns': 'minmax(0, 1fr)',
})
rules('.report-slot', { 'block-size': '100%', 'overflow': 'auto' })

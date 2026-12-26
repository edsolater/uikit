/** 示例选择让标签组填满分区，长内容由示例的插槽滚动。 */
import { rules, size, space, contentLayout } from '@/style-system'

rules('.report-tabs.Tabs', [
  size({ blockSize: '100%' }),
  space({ margin: '0' }),
  contentLayout({ gridTemplateRows: 'auto minmax(0, 1fr)', gridTemplateColumns: 'minmax(0, 1fr)' }),
])
rules('.report-slot', [size({ blockSize: '100%' }), { overflow: 'auto' }])

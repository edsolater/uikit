/** 标签组保持横向排列，并为关联面板留出阅读间距。 */
import { baseSpace, rules, margin } from '@/style-system'

rules('.Tabs', [
  {
    'display': 'grid',
    'gap': baseSpace,
    'min-inline-size': 0,
  },
  margin(),
])
rules('.Tabs-list', { 'display': 'flex', 'gap': baseSpace, 'overflow-x': 'auto' })

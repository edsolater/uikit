/** 标签组保持横向排列，并为关联面板留出阅读间距。 */
import { rules, size, space, contentLayout, baseSpace } from '@/style-system'

rules('.Tabs', [
  size({ minInlineSize: 0 }),
  space({ margin: 1 }),
  contentLayout({ display: 'grid', gap: baseSpace }),
])
rules('.Tabs-list', [contentLayout({ display: 'flex', gap: baseSpace }), { 'overflow-x': 'auto' }])

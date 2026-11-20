/** Database 独立拥有列宽档位、共享轨道与滚动区域的样式。 */
import { baseSpace, multiply, rules, token } from '@/style-system'
import { componentName } from './Database.prop'

export const databaseAutoWidth = token('24rem', { name: 'database-width-auto' })
export const databaseCompactWidth = token('8rem', { name: 'database-width-compact' })
export const databaseWideWidth = token('40rem', { name: 'database-width-wide' })

rules(`.${componentName}`, [
  // 动态列模板引用这些局部 Token，由 Database 根提供档位默认值。
  [databaseAutoWidth, databaseAutoWidth.default],
  [databaseCompactWidth, databaseCompactWidth.default],
  [databaseWideWidth, databaseWideWidth.default],
  {
    display: 'grid',
    'grid-template-columns': 'var(--database-columns)',
    'column-gap': multiply(baseSpace, 3),
    'row-gap': baseSpace,
    'justify-content': 'start',
    'min-inline-size': 0,
    'overflow-x': 'auto',
  },
])
rules('.Database-row', {
  display: 'grid',
  'grid-template-columns': 'subgrid',
  'grid-column': '1 / -1',
  'align-items': 'start',
})
const cellLayout = { 'min-inline-size': 0, 'overflow-wrap': 'break-word' }
rules('.Database-cell', cellLayout)
rules('.Database-header', { ...cellLayout, 'font-weight': 600 })
rules('.Database-caption', {
  'grid-column': '1 / -1',
  contain: 'inline-size',
  'overflow-wrap': 'anywhere',
})

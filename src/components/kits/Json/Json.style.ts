/** 保留 JSON 缩进并允许长字段折行。 */
import { rules } from '@/style-system'

rules('.Json', {
  'white-space': 'pre-wrap',
  'overflow-wrap': 'anywhere',
  'min-inline-size': 0,
})

/** 保留 JSON 缩进并允许长字段折行。 */
import { rules, margin } from '@/style-system'

rules('.Json', [
  margin(),
  {
    'white-space': 'pre-wrap',
    'overflow-wrap': 'anywhere',
    'min-inline-size': 0,
  },
])

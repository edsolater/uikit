/** 保留 JSON 缩进并允许长字段折行。 */
import { rules, size, space, contentText } from '@/style-system'

rules('.Json', [
  size({ minInlineSize: 0 }),
  space({ margin: 1 }),
  contentText({ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }),
])

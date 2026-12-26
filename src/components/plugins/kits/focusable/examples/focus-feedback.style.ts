/** 示例自身的操作目标与分组，不接管焦点插件规则。 */
import { rules, space, boundary, baseRadius } from '@/style-system'

rules('.focusable-example-target', [space({ padding: 1 }), boundary({ radius: baseRadius })])
rules('.focusable-example-headless', [
  space({ padding: 1 }),
  boundary({ radius: baseRadius, outline: { value: '2px dashed rebeccapurple', offset: '2px' } }),
])
rules('.focusable-example-group', [space({ padding: 1 }), boundary({ radius: baseRadius })])

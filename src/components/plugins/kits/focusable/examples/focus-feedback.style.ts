/** 示例自身的操作目标与分组，不接管焦点插件规则。 */
import { baseSpace, baseRadius, rules } from '@/style-system'

rules('.focusable-example-target', {
  padding: baseSpace,
  'border-radius': baseRadius,
})
rules('.focusable-example-headless', {
  padding: baseSpace,
  'border-radius': baseRadius,
  outline: '2px dashed rebeccapurple',
  'outline-offset': '2px',
})
rules('.focusable-example-group', {
  padding: baseSpace,
  'border-radius': baseRadius,
})

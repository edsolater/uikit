/** 拖动期间限制浏览器手势与过渡；位移由指针事务提供。 */
import { joinTokens, rules, token } from '@/style-system'

/** 提升到顶层的拖动源相对起点的水平位移，由指针事务同步写入。 */
export const dragX = token('0px', { name: 'drag-x' })

/** 提升到顶层的拖动源相对起点的垂直位移，由指针事务同步写入。 */
export const dragY = token('0px', { name: 'drag-y' })

rules(['@layer uikit', '[data-plugin~="draggable"]'], {
  'touch-action': 'none',
})

rules(['@layer uikit', '[data-interacting="true"]'], {
  'translate': joinTokens([dragX, dragY], 'in-sequence'),
  'pointer-events': 'none',
  'transition': 'none !important',
  'will-change': 'translate',
})

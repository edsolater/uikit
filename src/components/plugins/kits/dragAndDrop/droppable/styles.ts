/**
 * 拖放接收区的悬停与接收条件。
 *
 * 由接收插件在实际目标提供，供接收区和内部反馈读取。
 *
 * 区分命中目标和允许放下，便于显示拒绝提示。
 */
import { token } from '@/style-system'

/** 当前材料是否命中接收区，默认 0，命中时为 1。 */
export const dropHovering = token(0, { name: 'drop-hovering', address: '[data-plugin~="droppable"]' })

/** 当前材料是否可以放在接收区，默认 0，允许时为 1。 */
export const dropAcceptable = token(0, { name: 'drop-acceptable', address: '[data-plugin~="droppable"]' })

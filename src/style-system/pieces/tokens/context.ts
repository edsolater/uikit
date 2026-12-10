/**
 * 组件共用的具体 Context Token。
 *
 * Context Token 是概念而非机制：提供方用普通 Token 声明改变后代环境，消费方直接引用。
 *
 * 默认值发布在 root，没有提供方时后代取到它。
 */
import { token } from '../../token'

/** 后代可选用的显示方式建议，不决定提供者自身的 `display`。 */
export const contextDisplay = token('block', { name: 'context-display', address: ':root' })

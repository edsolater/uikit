/**
 * 组件共用的 Context Token。
 *
 * 普通 Token 表达样式值，Context Token 描述后代所处的环境。两者都用 `token()` 创建。
 *
 * 祖先只需描述环境，后代的具体样式自行决定是否响应、怎样响应。
 */
import { token } from '../../token'

/** 所在区域给后代的排版建议，默认是 `block`。Text 提供 `inline-block`，让采纳建议的图标随文字排版。 */
export const contextDisplay = token('block', { name: 'context-display', address: ':root' })

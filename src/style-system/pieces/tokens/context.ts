/**
 * 组件共用的 Context Token。
 *
 * 普通 Token 表达样式值，Context Token 描述后代所处的环境。两者都用 `token()` 创建。
 *
 * 祖先只需描述环境，后代的具体样式自行决定是否响应、怎样响应。
 */
import type { Rules } from '../../rule'
import { declare } from '../../operations/declare'
import { isDarkTheme, isReducedMotion } from '../conditions/environment'
import { token, conditionToken } from '../../token'
import { isHovered, isActive, isFocused, isFocusedWithin, isFocusVisible } from '../conditions/interaction'
import { stateCondition } from '../../state-condition'

/** 所在区域给后代的排版建议，默认是 `block`。Text 提供 `inline-block`，让采纳建议的图标随文字排版。 */
export const contextDisplay = token('block', { name: 'context-display', address: ':root' })

/** 当前区域的强调程度，默认普通，可减弱或加强。 */
export const contextEmphasis = token('normal', { name: 'emphasis', address: ':root', cases: ['soft', 'strong'] })
/** 当前区域的尺寸档位，默认普通，局部档位供内容自行换算。 */
export const contextSize = token('normal', { name: 'size', address: ':root', cases: ['small', 'large', 'xlarge'] })

/** 当前字段的校验结果。有效时为 0，无效时由字段提供 1。 */
export const invalid = token(0, { name: 'invalid' })
/** 消费位置的视口宽度小于 48rem 时为 1，供页面与网格切换布局。 */
export const narrowScreen = conditionToken(stateCondition('@media (width < 48rem)'), 'narrowScreen')
/** 组件结构查看浮层在当前页面打开时为 1，关闭时为 0。 */
export const structureViewOpen = conditionToken(
  stateCondition('body:has(.StructureViewOverlay:popover-open) &'),
  'structureViewOpen',
)

/** 当前动作默认可用。原生禁用或提供方显式禁用时为 1。 */
export const contextDisabled = conditionToken(stateCondition(':disabled'), 'disabled')
/** 指针是否悬停在当前目标，默认 0，悬停时为 1。 */
export const hover = conditionToken(isHovered, 'hover')
/** 当前目标是否正被按下，默认 0，按下时为 1。 */
export const active = conditionToken(isActive, 'active')
/** 当前目标自身是否有焦点，默认 0，有焦点时为 1。 */
export const focused = conditionToken(isFocused, 'focused')
/** 当前目标或后代是否有焦点，默认 0，区域内有焦点时为 1。 */
export const focusWithin = conditionToken(isFocusedWithin, 'focusWithin')
/** 当前目标是否需要可见焦点提示，默认 0，浏览器显示提示时为 1。 */
export const focusVisible = conditionToken(isFocusVisible, 'focus-visible', { focus: 1, focusVisible: 1 })
export { hover as contextHover, active as contextActive, focusVisible as contextFocusVisible }

/** 根主题是否为暗色，默认浅色。 */
export const contextDarkTheme = token(0, {
  name: 'dark-theme',
  address: ':root',
  onFirstScan: (): Rules => [[[':root', isDarkTheme], ...declare(contextDarkTheme, 1)]],
})
/** 用户是否要求减少动效，默认保留动效。 */
export const contextReducedMotion = token(0, {
  name: 'reduced-motion',
  address: ':root',
  onFirstScan: (): Rules => [[[isReducedMotion, ':root'], ...declare(contextReducedMotion, 1)]],
})

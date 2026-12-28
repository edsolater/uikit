/** 导航焦点轮廓由浏览器 focus-visible 决定，不改宿主的边框与阴影。 */
import {
  baseBorderWidth,
  baseSpace,
  boundary,
  brandColorTheme,
  conditionToken,
  joinTokens,
  multiply,
  rules,
  stateCondition,
  token,
} from '@/style-system'

/** 开启导航轮廓的宿主。 */
const host = ['@layer is', '[data-focusable-appearance]']

/** 宿主默认只提示自身焦点，within 同时提示后代的可见焦点。 */
const scope = token('self', { name: 'focusable-scope', address: host })

/** 当前宿主是否有可见焦点的后代，有时为 1。 */
const childVisible = conditionToken(stateCondition('&:has(:focus-visible)'), 'focusable-child-visible')

/** 当前宿主应否显示轮廓，默认 0，浏览器要求提示且在指定范围内时为 1。 */
const visible = token(0, {
  name: 'focusable-visible',
  address: host,
  state: { 'focusable-scope': { within: childVisible }, focusVisible: 1 },
})

/** 浏览器为宿主启用强制颜色时为 1。 */
const forcedColors = conditionToken(stateCondition('@media (forced-colors: active)'), 'focusable-forced-colors')

/** 普通模式使用品牌材料，强制颜色模式由系统提供可见的高亮色。 */
export const focusableColor = token(() => brandColorTheme, {
  name: 'focusable-color',
  state: { 'focusable-forced-colors': 'Highlight' },
})

/** 只有浏览器要求可见焦点时提供轮廓，不为普通鼠标聚焦增加提示。 */
export const focusableOutline = token('none', {
  name: 'focusable-outline',
  state: {
    'focusable-visible': joinTokens([multiply(baseBorderWidth, 2), 'solid', focusableColor], 'in-sequence'),
  },
})

/** 后代具有可见焦点时同样外移，不要求容器自身匹配 focus-visible。 */
export const focusableOutlineOffset = token('0px', {
  name: 'focusable-outline-offset',
  state: { 'focusable-visible': multiply(baseSpace, 1 / 4) },
})

rules(host, boundary({
  outline: { value: focusableOutline, offset: focusableOutlineOffset },
}))

/** 导航焦点轮廓由浏览器 focus-visible 决定，不改宿主的边框与阴影。 */
import {
  baseBorderWidth,
  baseSpace,
  boundary,
  brandColorTheme,
  multiply,
  rules,
  stateCondition,
  token,
} from '@/style-system'
import { joinTokens } from '@/style-system/pieces/token-factory/list'

const isFocusVisible = stateCondition('&:is(:focus-visible, [data-focusable-appearance="within"]:has(:focus-visible))')
const isForcedColorsActive = stateCondition('@media (forced-colors: active)')

/** 普通模式使用品牌材料，强制颜色模式由系统提供可见的高亮色。 */
export const focusableColor = token(() => brandColorTheme, {
  name: 'focusable-color',
  state: { [isForcedColorsActive]: 'Highlight' },
})

/** 只有浏览器要求可见焦点时提供轮廓，不为普通鼠标聚焦增加提示。 */
export const focusableOutline = token('none', {
  name: 'focusable-outline',
  state: {
    [isFocusVisible]: joinTokens([multiply(baseBorderWidth, 2), 'solid', focusableColor], 'in-sequence'),
  },
})

/** 后代具有可见焦点时同样外移，不要求容器自身匹配 focus-visible。 */
export const focusableOutlineOffset = token('0px', {
  name: 'focusable-outline-offset',
  state: { [isFocusVisible]: multiply(baseSpace, 1 / 4) },
})

rules(['@layer is', '[data-focusable-appearance]'], boundary({
  outline: { value: focusableOutline, offset: focusableOutlineOffset },
}))

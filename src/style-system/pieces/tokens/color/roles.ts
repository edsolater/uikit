/** 用途颜色在消费位置解释强调与交互环境，主题来源保留在根上。 */
import { token, type TokenStateInput } from '../../../token'
import { oklch } from '../../functions/oklch'
import { add, multiply } from '../../functions/calc'
import { interactiveColorStates } from './ui-token-state'
import { colorMix } from '../../functions/color-mix'
import {
  brandColorTheme,
  accentColorTheme,
  goodColorTheme,
  badColorTheme,
  warnColorTheme,
  infoColorTheme,
  canvasColorTheme,
  surfaceColorTheme,
  contentColorTheme,
  boundaryColorTheme,
  inkColorTheme,
} from './seeds'

/** 多个用途共用同一份输入配方，无需从已定义的 Token 读取状态。 */
const emphasis: TokenStateInput = {
  soft: base => oklch(base, { alpha: current => multiply(current, 0.14) }),
  // 加强时同时提亮并提高彩度。
  strong: base =>
    oklch(base, {
      lightness: current => add(current, 0.08),
      chroma: current => add(current, 0.02),
    }),
}

// 主题色来自根节点，强调程度由实际使用位置决定。
const localEmphasis = { address: undefined, state: emphasis }
export const brandColorEmphasis = token(brandColorTheme, { ...localEmphasis, name: 'brand-color-emphasis' })
export const accentColorEmphasis = token(accentColorTheme, { ...localEmphasis, name: 'accent-color-emphasis' })
export const goodColorEmphasis = token(goodColorTheme, { ...localEmphasis, name: 'good-color-emphasis' })
export const badColorEmphasis = token(badColorTheme, { ...localEmphasis, name: 'bad-color-emphasis' })
export const warnColorEmphasis = token(warnColorTheme, { ...localEmphasis, name: 'warn-color-emphasis' })
export const infoColorEmphasis = token(infoColorTheme, { ...localEmphasis, name: 'info-color-emphasis' })

/** 动作色按本地状态选择交互反馈，禁用时单独取基础色的透明度。 */
export const actionColor = token(brandColorTheme, {
  name: 'action-color',
  address: undefined,
  state: {
    ...emphasis,
    ...interactiveColorStates({ chromaResponse: 1 }),
    disabled: base => oklch(base, { alpha: current => multiply(current, 0.48) }),
  },
})

export const linkColor = token(actionColor, { name: 'link-color', address: undefined })

/** 画布本身就是根主题来源；局部元素只需引用，不重定位其主题条件。 */
export const canvasColor = canvasColorTheme

/** 中性区域的强调保留各自用途；主题仍由根来源负责。 */
export const surfaceColorEmphasis = token(surfaceColorTheme, {
  name: 'surface-color-emphasis',
  address: undefined,
  state: {
    soft: base => colorMix([base, 0.5], [canvasColorTheme, 0.5]),
    strong: base => colorMix([base, 0.9], [inkColorTheme, 0.1]),
  },
})
export const contentColorEmphasis = token(contentColorTheme, {
  name: 'content-color-emphasis',
  address: undefined,
  state: {
    soft: base => colorMix([base, 0.7], [surfaceColorTheme, 0.3]),
    strong: base => colorMix([base, 0.4], [inkColorTheme, 0.6]),
  },
})
export const boundaryColorEmphasis = token(boundaryColorTheme, {
  name: 'boundary-color-emphasis',
  address: undefined,
  state: {
    soft: base => oklch(base, { alpha: current => multiply(current, 0.5) }),
    strong: base => oklch(base, { alpha: current => multiply(current, 1.6) }),
  },
})

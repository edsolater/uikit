/**
 * 应用根主题的颜色来源。
 *
 * 提供页面底色、承载面、前景、边界和反馈的明暗主题颜色。
 *
 * 全局主题响应集中在根部，组件按角色引用，无需重复判断主题。
 */
import { whenDarkTheme } from '../../conditions/environment'
import { token, type Token } from '../../../token'
import { oklch, type OKLCHChanges } from '../../functions/oklch'
import { add, multiply } from '../../functions/calc'
import { colorMix } from '../../functions/color-mix'
import { brandColor } from './brand-color'
import { goodColor, badColor, warnColor, infoColor } from './ui-info-color'
import { paperColor } from './palette'

/** 品牌材料随明暗主题变化的颜色来源。 */
export const brandColorTheme = token(brandColor, {
  name: 'brand-color-theme',
  address: ':root',
  state: [
    [
      whenDarkTheme,
      base =>
        oklch(base, {
          lightness: current => add(current, 0.12),
          chroma: current => add(current, -0.02),
        }),
    ],
  ],
})
/** 从品牌色派生的强调色，为强调材料提供主题颜色来源。 */
export const accentColorTheme = token(
  oklch(brandColorTheme, {
    hue: current => add(current, -18),
    lightness: current => add(current, 0.04),
    chroma: current => add(current, 0.01),
  }),
  {
    name: 'accent-color-theme',
    address: ':root',
    state: [
      [
        whenDarkTheme,
        base => oklch(base, { chroma: current => add(current, -0.01) }),
      ],
    ],
  },
)

/**
 * 把 94% 的反馈色和 6% 的低彩度品牌色混合，再按各自的配置调整暗色主题。
 * @param source - 基础反馈颜色
 * @param name - 颜色标识
 * @param darkChanges - 暗色下的通道调整
 * @returns 明暗主题下使用的反馈色
 * @example
 * createFeedbackTheme(goodColor, 'success', { lightness: 0.7 }) // 暗色主题下明度为 0.7
 */
function createFeedbackTheme(
  source: Token,
  name: string,
  darkChanges: OKLCHChanges,
): Token {
  return token(
    colorMix(
      [source, 0.94],
      [oklch(brandColorTheme, { lightness: 0.5, chroma: 0.018 }), 0.06],
    ),
    {
      name,
      address: ':root',
      state: [[whenDarkTheme, base => oklch(base, darkChanges)]],
    },
  )
}

/** 成功反馈的主题颜色来源。 */
export const goodColorTheme = createFeedbackTheme(
  goodColor,
  'good-color-theme',
  {
    lightness: current => add(current, 0.1),
    chroma: current => add(current, -0.02),
  },
)
/** 错误反馈的主题颜色来源。 */
export const badColorTheme = createFeedbackTheme(badColor, 'bad-color-theme', {
  lightness: current => add(current, 0.17),
  chroma: current => add(current, -0.01),
  hue: current => add(current, -2.07),
})
/** 警告反馈的主题颜色来源。 */
export const warnColorTheme = createFeedbackTheme(
  warnColor,
  'warn-color-theme',
  {
    lightness: current => add(current, 0.06),
    chroma: current => add(current, -0.02),
  },
)
/** 信息反馈的主题颜色来源。 */
export const infoColorTheme = createFeedbackTheme(
  infoColor,
  'info-color-theme',
  {
    lightness: current => add(current, 0.1),
    chroma: current => add(current, -0.02),
  },
)

/** 页面底色的主题来源，位于承载内容的表面之下。 */
export const canvasColorTheme = token(
  oklch({ lightness: 0.945, chroma: 0.006, hue: 260 }),
  {
    name: 'canvas-color-theme',
    address: ':root',
    state: [
      [
        whenDarkTheme,
        base =>
          oklch(base, {
            lightness: current => add(current, -0.815),
            chroma: current => add(current, 0.004),
          }),
      ],
    ],
  },
)
/** 卡片、面板等内容承载面的主题颜色来源。 */
export const surfaceColorTheme = token(paperColor, {
  name: 'surface-color-theme',
  address: ':root',
  state: [
    [
      whenDarkTheme,
      base =>
        oklch(base, {
          lightness: current => add(current, -0.81),
          chroma: current => add(current, 0.009),
        }),
    ],
  ],
})
/** 常规文字和内容前景的主题颜色来源；强调极值由 ink 提供。 */
export const contentColorTheme = token(
  oklch({ lightness: 0.26, chroma: 0.005, hue: 260 }),
  {
    name: 'content-color-theme',
    address: ':root',
    state: [
      [
        whenDarkTheme,
        base =>
          oklch(base, {
            lightness: current => add(current, 0.61),
            chroma: current => add(current, 0.001),
          }),
      ],
    ],
  },
)
/** 分隔线和轮廓等边界材料的主题颜色来源。 */
export const boundaryColorTheme = token(
  oklch({ lightness: 0.42, chroma: 0.006, hue: 260, alpha: 0.18 }),
  {
    name: 'boundary-color-theme',
    address: ':root',
    state: [
      [
        whenDarkTheme,
        base =>
          oklch(base, {
            lightness: current => add(current, -0.11),
            chroma: current => add(current, 0.008),
            alpha: current => multiply(current, 1 / 0.18),
          }),
      ],
    ],
  },
)
/** 明暗主题中用于强调混色的黑白极值，不作为常规内容前景。 */
export const inkColorTheme = token('black', {
  name: 'ink-color-theme',
  address: ':root',
  state: [[whenDarkTheme, 'white']],
})

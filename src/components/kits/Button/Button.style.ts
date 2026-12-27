/**
 * 按钮的完整样式定义。
 *
 * 按钮样式把本地选择提供为环境，独立的控制点在按钮地址读取这些值。
 *
 * 将外观、语气与交互保持为独立状态，避免后续规则重复改写基础定义。
 */
import { componentName } from './Button.prop'
import { buttonMapping } from './Button.mapping'
import {
  rules,
  token,
  baseMargin,
  type JSSValuable,
  elevation,
  size,
  space,
  contentLayout,
  boundary,
  paint,
  contentText,
  clickable,
  atom,
  createNewTokenGenerator,
  multiply,
  colorMix,
  color,
  brandColor,
  badColor,
  contentColor,
  surfaceColor,
  paperColor,
  interactiveColorStates,
  baseSpace,
  textSize,
  textSizeScale,
  sizedSpace,
  sizedControl,
  contextEmphasis,
  fontWeight,
  baseBorderWidth,
  baseOpacity,
  baseShadow,
  baseShadowSmall,
} from '@/style-system'

import type { StyleConfig } from '../../tools/styleConfig'

const buttonAddress = ['@layer uikit', `.${componentName}`]
const buttonToken = createNewTokenGenerator({
  prefixName: 'button',
  address: buttonAddress,
})

// 当前按钮的外观。未指定时取映射表的轮廓默认值，实例可覆盖。
const appearance = token(buttonMapping.appearance.undefined, {
  address: buttonAddress,
  name: 'appearance',
  cases: ['filled', 'outlined', 'plain'],
})
// 当前动作的语气。默认普通，危险动作提供 danger。
const tone = token('normal', { address: buttonAddress, name: 'tone', cases: ['danger'] })
// 当前动作是否等待结果。空闲时为 0，加载时为 1。
const loading = token(0, { address: buttonAddress, name: 'loading' })

export const buttonColorSource = buttonToken(brandColor, {
  state: { ...interactiveColorStates({ chromaResponse: 1 }), danger: badColor },
})

export const buttonSurfaceColor = buttonToken(
  colorMix(
    {
      color: {
        base: buttonColorSource,
        alpha: current => multiply(current, 0.14),
      },
      weight: 0.18,
    },
    surfaceColor,
  ),
  { state: { plain: 'transparent', filled: buttonColorSource } },
)

export const buttonContentColor = buttonToken(contentColor, {
  state: { danger: buttonColorSource, filled: paperColor },
})

export const buttonBoundaryColor = buttonToken(
  color({
    base: buttonColorSource,
    alpha: current => multiply(current, 0.44),
  }),
)
export const buttonBorderColor = buttonToken('transparent', {
  state: { outlined: buttonBoundaryColor },
})
export const buttonBorderWidth = buttonToken(baseBorderWidth, {
  state: { plain: 0 },
})
export const buttonRadius = buttonToken('999px', { state: { plain: 0 } })

export const buttonTextSize = buttonToken(multiply(textSize, textSizeScale))
export const buttonFontWeight = buttonToken(multiply(fontWeight, 7 / 4))
export const buttonMinHeight = buttonToken(sizedControl)
export const buttonGap = buttonToken(sizedSpace)
export const buttonPaddingBlock = buttonToken(sizedSpace, {
  state: { small: multiply(baseSpace, 1 / 2), xlarge: multiply(baseSpace, 3 / 2) },
})
export const buttonPaddingInline = buttonToken(multiply(baseSpace, 3))
export const buttonBoxShadow = buttonToken(baseShadowSmall, {
  state: {
    hover: baseShadow,
    filled: baseShadow,
    plain: 'none',
    active: 'none',
    disabled: 'none',
  },
})
// 强调选择后、禁用缩放前的独立透明度阶段，供外部引用与最终计算。
export const buttonOpacitySource = buttonToken(
  multiply(baseOpacity, contextEmphasis({ soft: 0.7, normal: 0.9, strong: 1 })),
)
export const buttonOpacity = buttonToken(buttonOpacitySource, {
  state: { disabled: base => multiply(base, 0.48 / 0.9) },
})

/**
 * 轻量按钮沿用页面原有布局。
 * @param value - 其他外观使用的间距或最小高度
 * @returns 普通外观取给定值，plain 让出当前规则的声明
 */
const layout = (value: JSSValuable) => atom(value, { plain: 'revert-rule' })

rules(buttonAddress, [
  elevation({ shadow: buttonBoxShadow, opacity: buttonOpacity }),
  size({ minHeight: layout(buttonMinHeight) }),
  space({
    margin: layout(multiply(baseMargin, 0.5)),
    padding: { block: layout(buttonPaddingBlock), inline: layout(buttonPaddingInline) },
  }),
  contentLayout({ mode: 'center', gap: buttonGap }),
  boundary({
    border: [buttonBorderWidth, 'solid', buttonBorderColor],
    radius: buttonRadius,
    cornerShape: 'squircle',
  }),
  paint({ fg: buttonContentColor, bg: buttonSurfaceColor }),
  contentText({ fontSize: buttonTextSize, fontWeight: buttonFontWeight }),
  clickable({
    press: true,
    transition: true,
    cursor: atom('pointer', { loading: 'progress', disabled: 'not-allowed' }),
    userSelect: 'none',
    focusColor: buttonBoundaryColor,
  }),
  { 'align-self': 'center' },
])

/** 按钮应用可配置的已有间距控制点。 */
export interface ButtonStyleConfig {
  /** 图标与文字等子内容之间的间距。 */
  $gap?: string
}

/** 按钮的可选样式输入只解释已有间距控制点。 */
export const buttonStyleConfig = {
  // 设置按钮里图标和文字的间距
  $gap: value => buttonGap.set(value),
} satisfies StyleConfig<ButtonStyleConfig>

/**
 * 按钮的完整样式定义。
 *
 * Token 在按钮地址定义基础与状态，rules 只消费属性和效果。
 *
 * 将外观、语气与交互保持为独立状态，避免后续规则重复改写基础定义。
 */
import { componentName } from './Button.prop'
import {
  rules,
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
  controlSize,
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

export const buttonColorSource = buttonToken(brandColor, {
  state: [interactiveColorStates({ chromaResponse: 1 }), { danger: badColor }],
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
  {
    state: {
      plain: 'transparent',
      filled: buttonColorSource,
    },
  },
)

export const buttonContentColor = buttonToken(contentColor, {
  state: { toned: buttonColorSource, filled: paperColor },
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

export const buttonTextSize = buttonToken(textSize)
export const buttonFontWeight = buttonToken(multiply(fontWeight, 7 / 4))
export const buttonMinHeight = buttonToken(controlSize, {
  state: { plain: 'omit' },
})
export const buttonGap = buttonToken(baseSpace)
export const buttonPaddingBlock = buttonToken(baseSpace, {
  state: {
    small: base => multiply(base, 1 / 2),
    xlarge: base => multiply(base, 3 / 2),
    plain: 'omit',
  },
})
export const buttonPaddingInline = buttonToken(multiply(baseSpace, 3), {
  state: { plain: 'omit' },
})
export const buttonBoxShadow = buttonToken(baseShadowSmall, {
  state: {
    filled: baseShadow,
    hover: baseShadow,
    active: 'none',
    disabled: 'none',
    plain: 'none',
  },
})
// 强调选择后、禁用缩放前的独立透明度阶段，供外部引用与最终计算。
export const buttonOpacitySource = buttonToken(multiply(baseOpacity, 0.9), {
  state: { soft: multiply(baseOpacity, 0.7), strong: baseOpacity },
})
export const buttonOpacity = buttonToken(buttonOpacitySource, {
  state: { disabled: base => multiply(base, 0.48 / 0.9) },
})

rules(buttonAddress, [
  elevation({ shadow: buttonBoxShadow, opacity: buttonOpacity }),
  size({ minHeight: buttonMinHeight }),
  space({
    margin: atom(0.5, { plain: 'omit' }),
    padding: [buttonPaddingBlock, buttonPaddingInline],
  }),
  contentLayout({
    mode: 'center',
    gap: buttonGap,
  }),
  boundary({
    border: [buttonBorderWidth, 'solid', buttonBorderColor],
    radius: buttonRadius,
    cornerShape: 'squircle',
  }),
  paint({ fg: buttonContentColor, bg: buttonSurfaceColor }),
  contentText({
    fontSize: buttonTextSize,
    fontWeight: buttonFontWeight,
  }),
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

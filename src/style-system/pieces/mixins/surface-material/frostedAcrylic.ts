/**
 * 磨砂亚克力配方。
 *
 * 为同一宿主生成透光底色、背景滤镜和两层装饰。
 *
 * 默认配方与实例调参共用一套纹理和边缘光。
 */
import { createJSSContent, type JSSValuable } from '../../../content'
import type { DeclarationObject } from '../../../rule'
import { token, cssTokenName } from '../../../token'
import { frostedAcrylicDefaults } from './frostedAcrylic.defaults'

/** 纹理在图像内部完成去色和不透明化，颗粒强度留给宿主控制。 */
const noise = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128">
  <filter id="noise" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/>
    <feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>
  </filter>
  <rect width="100%" height="100%" filter="url(#noise)"/>
</svg>`

const texture = token(`url("data:image/svg+xml,${encodeURIComponent(noise)}")`, {
  name: 'frosted-acrylic-noise',
  address: ':root',
})

const blur = token(frostedAcrylicDefaults.blur + 'px', 'frosted-acrylic-blur')
const saturation = token(frostedAcrylicDefaults.saturation / 100, 'frosted-acrylic-saturation')
const contrast = token(frostedAcrylicDefaults.contrast / 100, 'frosted-acrylic-contrast')
const tint = token(`rgb(${frostedAcrylicDefaults.tintRGB} / ${frostedAcrylicDefaults.tint}%)`, 'frosted-acrylic-tint')
const grain = token(frostedAcrylicDefaults.grain / 100, 'frosted-acrylic-grain')
const edgeWidth = token(frostedAcrylicDefaults.edgeWidth + 'px', 'frosted-acrylic-edge-width')
const edgeOpacity = token(frostedAcrylicDefaults.edgeOpacity / 100, 'frosted-acrylic-edge-opacity')

// 在宿主计算装饰参数，伪元素直接继承结果，保留宿主的实例覆盖。
const layerGrain = token(undefined)
const layerEdgeWidth = token(undefined)
const layerEdgeOpacity = token(undefined)

/** 磨砂亚克力配方。组件样式配置可按实例调用 set 调整参数。 */
export const frostedAcrylicTokens = { blur, saturation, contrast, tint, grain, edgeWidth, edgeOpacity }

/** 显式传入的参数替代对应的默认 Token。 */
export interface FrostedAcrylicOptions {
  /** 背景模糊半径，使用 CSS 长度。 */
  blur?: Exclude<JSSValuable, number> | 0
  /** 背景饱和度倍率。 */
  saturation?: JSSValuable
  /** 背景对比度倍率。 */
  contrast?: JSSValuable
  /** 透光底色。 */
  tint?: JSSValuable
  /** 颗粒层的不透明度。 */
  grain?: JSSValuable
  /** 高光宽度，使用 CSS 长度。 */
  edgeWidth?: Exclude<JSSValuable, number> | 0
  /** 高光层的不透明度。 */
  edgeOpacity?: JSSValuable
}

/**
 * 滤镜参数在某个状态让位时使用中性值，不继承外层材质的参数。
 * @param input - 可随状态让位的滤镜参数
 * @param initialValue - 无模糊或不改变色彩的初值
 * @returns 在当前宿主生效的滤镜参数
 */
function filterParameter(input: JSSValuable, initialValue: string | number) {
  return token(() => input, { registration: { syntax: '*', inherits: false, initialValue } })
}

/**
 * 为宿主添加磨砂底色、颗粒和边缘光。占用 ::before 和 ::after，两层装饰继承面板圆角。
 * @param arg1 - 在宿主上生效的材质参数，未指定的参数使用默认 Token
 * @returns 宿主与两层装饰的声明
 * @example
 * rules('.Panel', frostedAcrylic({ blur: atom('16px', { hover: '24px' }) })) // 悬停时背景模糊半径增至 24px
 */
export function frostedAcrylic({
  blur = frostedAcrylicTokens.blur,
  saturation = frostedAcrylicTokens.saturation,
  contrast = frostedAcrylicTokens.contrast,
  tint = frostedAcrylicTokens.tint,
  grain = frostedAcrylicTokens.grain,
  edgeWidth = frostedAcrylicTokens.edgeWidth,
  edgeOpacity = frostedAcrylicTokens.edgeOpacity,
}: FrostedAcrylicOptions = {}): DeclarationObject {
  const mask = 'linear-gradient(#fff 0 0)'
  const blurRadius = filterParameter(blur, '0px')
  const colorSaturation = filterParameter(saturation, 1)
  const colorContrast = filterParameter(contrast, 1)
  return {
    [cssTokenName(layerGrain)]: grain,
    [cssTokenName(layerEdgeWidth)]: edgeWidth,
    [cssTokenName(layerEdgeOpacity)]: edgeOpacity,
    'background-image': createJSSContent(
      // 用同色渐变单独承载染色，保留 paint 选择的底色。
      resolve => {
        const color = resolve(tint)
        return color === undefined ? undefined : `linear-gradient(${color}, ${color})`
      },
      [tint],
    ),
    'backdrop-filter': createJSSContent(
      resolve => `blur(${resolve(blurRadius)}) saturate(${resolve(colorSaturation)}) contrast(${resolve(colorContrast)})`,
      [blurRadius, colorSaturation, colorContrast],
    ),
    // 背景滤镜建立包含块和堆叠上下文，两层装饰都绘制在普通内容下方。
    content: [
      [['&::before, &::after'], undefined, '""'],
      [['&::before, &::after'], 'position', 'absolute'],
      [['&::before, &::after'], 'inset', 0],
      [['&::before, &::after'], 'border-radius', 'inherit'],
      [['&::before, &::after'], 'pointer-events', 'none'],
      [['&::before, &::after'], 'z-index', -1],
      [['&::before'], 'background-image', texture],
      [['&::before'], 'mix-blend-mode', 'soft-light'],
      [['&::before'], 'opacity', layerGrain.toCSSString()],
      [['&::after'], 'padding', layerEdgeWidth.toCSSString()],
      [['&::after'], 'opacity', layerEdgeOpacity.toCSSString()],
      [['&::after'], 'background-image', 'linear-gradient(135deg, #fff, #aaa 25%, #808080 45%, #555 65%, #eee)'],
      [['&::after'], 'mix-blend-mode', 'overlay'],
      [['&::after'], 'mask', `${mask} content-box, ${mask}`],
      [['&::after'], 'mask-composite', 'exclude'],
    ],
  }
}

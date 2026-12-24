/** 磨砂亚克力材质。 */
import { createJSSContent, type JSSValuable } from '../../../content'
import type { DeclarationObject } from '../../../rule'
import { token } from '../../../token'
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

/** frostedAcrylic() 默认使用的材质参数，可在组件样式配置中按实例调用 set。 */
export const frostedAcrylicTokens = {
  radius: token(frostedAcrylicDefaults.radius + 'px', 'frosted-acrylic-radius'),
  blur: token(frostedAcrylicDefaults.blur + 'px', 'frosted-acrylic-blur'),
  saturation: token(frostedAcrylicDefaults.saturation / 100, 'frosted-acrylic-saturation'),
  contrast: token(frostedAcrylicDefaults.contrast / 100, 'frosted-acrylic-contrast'),
  tint: token(`rgb(${frostedAcrylicDefaults.tintRGB} / ${frostedAcrylicDefaults.tint}%)`, 'frosted-acrylic-tint'),
  grain: token(frostedAcrylicDefaults.grain / 100, 'frosted-acrylic-grain'),
  edgeWidth: token(frostedAcrylicDefaults.edgeWidth + 'px', 'frosted-acrylic-edge-width'),
  edgeOpacity: token(frostedAcrylicDefaults.edgeOpacity / 100, 'frosted-acrylic-edge-opacity'),
}

/** 显式传入的参数替代对应的默认 Token。 */
export interface FrostedAcrylicOptions {
  /** 面板与两层装饰共用的圆角。 */
  radius?: JSSValuable
  /** 背景模糊半径，使用 CSS 长度。 */
  blur?: JSSValuable
  /** 背景饱和度倍率。 */
  saturation?: JSSValuable
  /** 背景对比度倍率。 */
  contrast?: JSSValuable
  /** 透光底色。 */
  tint?: JSSValuable
  /** 颗粒层的不透明度。 */
  grain?: JSSValuable
  /** 高光宽度，使用 CSS 长度。 */
  edgeWidth?: JSSValuable
  /** 高光层的不透明度。 */
  edgeOpacity?: JSSValuable
}

/**
 * 为宿主添加磨砂底色、颗粒和边缘光。占用 ::before 和 ::after，两层装饰继承面板圆角。
 * @param options - 材质参数，状态条件在宿主上生效
 * @returns 宿主与两层装饰的声明
 * @example
 * rules('.Panel', [frostedAcrylic({ blur: atom('16px', { hover: '24px' }) })])
 */
export function frostedAcrylic({
  radius = frostedAcrylicTokens.radius,
  blur = frostedAcrylicTokens.blur,
  saturation = frostedAcrylicTokens.saturation,
  contrast = frostedAcrylicTokens.contrast,
  tint = frostedAcrylicTokens.tint,
  grain = frostedAcrylicTokens.grain,
  edgeWidth = frostedAcrylicTokens.edgeWidth,
  edgeOpacity = frostedAcrylicTokens.edgeOpacity,
}: FrostedAcrylicOptions = {}): DeclarationObject {
  const mask = 'linear-gradient(#fff 0 0)'
  return {
    'border-radius': radius,
    'background-color': tint,
    'backdrop-filter': createJSSContent(
      resolve => `blur(${resolve(blur)}) saturate(${resolve(saturation)}) contrast(${resolve(contrast)})`,
      [blur, saturation, contrast],
    ),
    '--frosted-acrylic-layer-grain': grain,
    '--frosted-acrylic-layer-edge-width': edgeWidth,
    '--frosted-acrylic-layer-edge-opacity': edgeOpacity,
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
      [['&::before'], 'opacity', 'var(--frosted-acrylic-layer-grain)'],
      [['&::after'], 'padding', 'var(--frosted-acrylic-layer-edge-width)'],
      [['&::after'], 'opacity', 'var(--frosted-acrylic-layer-edge-opacity)'],
      [['&::after'], 'background', 'linear-gradient(135deg, #fff, #aaa 25%, #808080 45%, #555 65%, #eee)'],
      [['&::after'], 'mix-blend-mode', 'overlay'],
      [['&::after'], 'mask', `${mask} content-box, ${mask}`],
      [['&::after'], 'mask-composite', 'exclude'],
    ],
  }
}

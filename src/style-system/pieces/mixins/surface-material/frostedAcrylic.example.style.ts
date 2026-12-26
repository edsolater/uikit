/**
 * 磨砂亚克力天气面板的预览样式。
 *
 * 把滑杆读数应用到面板，让湖面、山脊和落日穿过面板边缘。
 *
 * 方便在同一幅风景上对照滤镜内外的细节。
 */
import type { StyleConfig } from '@/components'
import { frostedAcrylicDefaults } from './frostedAcrylic.defaults'
import {
  rules,
  elevation,
  size,
  space,
  contentLayout,
  boundary,
  material,
  paint,
  contentText,
  frostedAcrylicTokens,
  token,
} from '@/style-system'

rules('.frosted-acrylic-example', contentLayout({ display: 'grid', gap: '16px' }))

rules('.frosted-acrylic-landscape', [
  size({ minHeight: 'clamp(320px, 46svh, 500px)' }),
  contentLayout({ display: 'grid', placeItems: 'center' }),
  boundary({ radius: '24px' }),
  {
    background: `
    radial-gradient(ellipse 76% 33% at 95% 102%, #162552 70%, transparent 70.5%),
    radial-gradient(ellipse 65% 38% at 5% 102%, #254276 71%, transparent 71.5%),
    radial-gradient(ellipse 85% 40% at 103% 86%, #43568f 68%, transparent 68.5%) 0 0 / 100% 70% no-repeat,
    radial-gradient(ellipse 86% 56% at -8% 95%, #826a9c 74%, transparent 74.5%) 0 0 / 100% 70% no-repeat,
    radial-gradient(circle at 65% 41%, #fff9cf 0 7%, transparent 7.2%),
    linear-gradient(175deg, #3952a0, #b895d8 26%, #ff9a91 46%, #ffce94 63%, transparent 70%) 0 0 / 100% 100% no-repeat,
    repeating-linear-gradient(0deg, #fff2 0 1px, transparent 1px 5px),
    linear-gradient(#f99c85 66%, #485ba6 100%)`,
  },
])

const previewRadius = token(frostedAcrylicDefaults.radius + 'px', 'acrylic-preview-radius')

rules('.frosted-acrylic-weather', [
  elevation({ shadow: '0 12px 32px #16163424, 0 2px 4px #16163412' }),
  size({ width: 'min(92%, 420px)' }),
  space({ padding: 'clamp(16px, 4vw, 28px)' }),
  contentLayout({ display: 'grid', gap: '16px' }),
  boundary({ radius: previewRadius }),
  material('frostedAcrylic'),
  paint({ fg: '#171835' }),
  contentText({ fontSize: '14px', fontVariantNumeric: 'tabular-nums' }),
])
rules(['.frosted-acrylic-weather[data-frosted-acrylic="rim"]', '&::after'], {
  'background-image': 'linear-gradient(155deg, #fff 15%, #ffffff80 38%, #29285236 73%, #ffffffca)',
  'mix-blend-mode': 'normal',
})
rules('.frosted-acrylic-current', [
  contentLayout({ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }),
  contentText({ lineHeight: 1.65 }),
])
rules('.frosted-acrylic-location', contentText({ fontSize: '18px' }))
rules(
  '.frosted-acrylic-temperature',
  contentText({ fontSize: '52px', fontWeight: 300, lineHeight: 1, letterSpacing: '-0.06em' }),
)
rules('.frosted-acrylic-forecast', [
  space({ padding: { top: '14px' } }),
  contentLayout({ display: 'grid', gridTemplateColumns: '1fr 1fr auto auto', gap: '12px clamp(8px, 3vw, 20px)' }),
  boundary({ borderTop: '1px solid #17183526' }),
])
rules('.frosted-acrylic-rain', [paint({ fg: '#353759' }), contentText({ textAlign: 'right' })])

/** 滑杆使用像素及百分数，统一在实例配置中换算。 */
export interface FrostedAcrylicSettings {
  radius: number
  edgeWidth: number
  edgeOpacity: number
  blur: number
  saturation: number
  contrast: number
  tintRGB: string
  tint: number
  grain: number
}

export interface PreviewConfig {
  $material?: FrostedAcrylicSettings
}

export const previewConfig = {
  // 把滑杆读数换成当前预览面板的材质参数。
  $material: value => {
    previewRadius.set(value.radius + 'px')
    frostedAcrylicTokens.edgeWidth.set(value.edgeWidth + 'px')
    frostedAcrylicTokens.edgeOpacity.set(value.edgeOpacity / 100)
    frostedAcrylicTokens.blur.set(value.blur + 'px')
    frostedAcrylicTokens.saturation.set(value.saturation / 100)
    frostedAcrylicTokens.contrast.set(value.contrast / 100)
    frostedAcrylicTokens.tint.set('rgb(' + value.tintRGB + ' / ' + value.tint + '%)')
    frostedAcrylicTokens.grain.set(value.grain / 100)
  },
} satisfies StyleConfig<PreviewConfig>

rules('.frosted-acrylic-adjustments', contentLayout({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 205px), 1fr))',
  gap: '6px 24px',
}))
rules('.frosted-acrylic-setting', [
  contentLayout({ display: 'flex', justifyContent: 'space-between' }),
  contentText({ fontSize: '14px', fontVariantNumeric: 'tabular-nums' }),
])

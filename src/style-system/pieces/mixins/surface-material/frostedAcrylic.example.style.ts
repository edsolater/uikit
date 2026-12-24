/** 让湖面、山脊和落日穿过面板边缘，方便对照滤镜内外的细节。 */
import type { StyleConfig } from '@/components'
import { frostedAcrylic, frostedAcrylicTokens, rules } from '@/style-system'

rules('.frosted-acrylic-example', { display: 'grid', gap: '16px' })

rules('.frosted-acrylic-landscape', {
  display: 'grid',
  'place-items': 'center',
  'min-height': 'clamp(320px, 46svh, 500px)',
  'border-radius': '24px',
  background: `
    radial-gradient(ellipse 76% 33% at 95% 102%, #162552 70%, transparent 70.5%),
    radial-gradient(ellipse 65% 38% at 5% 102%, #254276 71%, transparent 71.5%),
    radial-gradient(ellipse 85% 40% at 103% 86%, #43568f 68%, transparent 68.5%) 0 0 / 100% 70% no-repeat,
    radial-gradient(ellipse 86% 56% at -8% 95%, #826a9c 74%, transparent 74.5%) 0 0 / 100% 70% no-repeat,
    radial-gradient(circle at 65% 41%, #fff9cf 0 7%, transparent 7.2%),
    linear-gradient(175deg, #3952a0, #b895d8 26%, #ff9a91 46%, #ffce94 63%, transparent 70%) 0 0 / 100% 100% no-repeat,
    repeating-linear-gradient(0deg, #fff2 0 1px, transparent 1px 5px),
    linear-gradient(#f99c85 66%, #485ba6 100%)`,
})

rules('.frosted-acrylic-weather', {
  display: 'grid',
  gap: '16px',
  width: 'min(92%, 420px)',
  padding: 'clamp(16px, 4vw, 28px)',
  'box-sizing': 'border-box',
  'box-shadow': '0 12px 32px #16163424, 0 2px 4px #16163412',
  color: '#171835',
  'font-size': '14px',
  'font-variant-numeric': 'tabular-nums',
})
rules('.frosted-acrylic-current', {
  display: 'flex',
  'align-items': 'center',
  'justify-content': 'space-between',
  'line-height': 1.65,
})
rules('.frosted-acrylic-location', { 'font-size': '18px' })
rules('.frosted-acrylic-temperature', {
  'font-size': '52px',
  'line-height': 1,
  'letter-spacing': '-0.06em',
  'font-weight': 300,
})
rules('.frosted-acrylic-forecast', {
  display: 'grid',
  'grid-template-columns': '1fr 1fr auto auto',
  'column-gap': 'clamp(8px, 3vw, 20px)',
  'row-gap': '12px',
  'border-top': '1px solid #17183526',
  'padding-top': '14px',
})
rules('.frosted-acrylic-rain', { 'text-align': 'right', color: '#353759' })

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
  $material: value => {
    frostedAcrylicTokens.radius.set(value.radius + 'px')
    frostedAcrylicTokens.edgeWidth.set(value.edgeWidth + 'px')
    frostedAcrylicTokens.edgeOpacity.set(value.edgeOpacity / 100)
    frostedAcrylicTokens.blur.set(value.blur + 'px')
    frostedAcrylicTokens.saturation.set(value.saturation / 100)
    frostedAcrylicTokens.contrast.set(value.contrast / 100)
    frostedAcrylicTokens.tint.set('rgb(' + value.tintRGB + ' / ' + value.tint + '%)')
    frostedAcrylicTokens.grain.set(value.grain / 100)
  },
} satisfies StyleConfig<PreviewConfig>

rules('.frosted-acrylic-weather', [frostedAcrylic()])
rules(['.frosted-acrylic-weather[data-frosted-acrylic="rim"]', '&::after'], {
  background: 'linear-gradient(155deg, #fff 15%, #ffffff80 38%, #29285236 73%, #ffffffca)',
  'mix-blend-mode': 'normal',
})

rules('.frosted-acrylic-adjustments', {
  display: 'grid',
  'grid-template-columns': 'repeat(auto-fit, minmax(min(100%, 205px), 1fr))',
  gap: '6px 24px',
})
rules('.frosted-acrylic-setting', {
  display: 'flex',
  'justify-content': 'space-between',
  'font-size': '14px',
  'font-variant-numeric': 'tabular-nums',
})

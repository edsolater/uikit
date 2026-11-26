/**
 * StableCell 的自然内容与空间过渡样式。
 *
 * 保持字形与自然测量独立，不把容器缩放当作尺寸变化。
 *
 * 外部布局可以分配空间，独立实例则随内容自然收放。
 */
import { rules, token } from '@/style-system'
import type { StyleConfig } from '../../tools/styleConfig'

/** 当前实例可直接覆盖的尺寸 Token。 */
export interface StableCellStyleConfig {
  /** 容器宽度，支持 CSS 长度和 auto。 */
  $stableCellWidth?: string
  /** 容器高度，支持 CSS 长度和 auto。 */
  $stableCellHeight?: string
}

/** 独立实例的占位空间，共享布局可以省略。 */
interface StableCellSizeStyleConfig {
  /** 当前可用宽度。 */
  $width?: number
  /** 当前可用高度。 */
  $height?: number
}

/** 默认跟随自然内容或外部轨道。 */
const stableCellWidth = token('auto', { name: 'stable-cell-width', address: '.StableCell' })
/** 默认高度允许自然内容自动生长。 */
const stableCellHeight = token('auto', { name: 'stable-cell-height', address: '.StableCell' })

/** 外部尺寸覆盖归当前 StableCell 实例。 */
export const stableCellStyleConfig = {
  /** 覆盖实例宽度。 */
  $stableCellWidth: value => stableCellWidth.set(value),
  /** 覆盖实例高度。 */
  $stableCellHeight: value => stableCellHeight.set(value),
} satisfies StyleConfig<StableCellStyleConfig>

/** 独立容器将记忆/估计的结果用于真实占位。 */
export const stableCellSizeStyleConfig = {
  /**
   * 宽度结果转换为 CSS 尺寸。
   */
  $width: value => stableCellWidth.set(String(value) + 'px'),
  /**
   * 高度结果转换为 CSS 尺寸。
   */
  $height: value => stableCellHeight.set(String(value) + 'px'),
} satisfies StyleConfig<StableCellSizeStyleConfig>

rules('.StableCell', {
  'box-sizing': 'border-box',
  'min-width': '0',
  'width': stableCellWidth,
  'height': stableCellHeight,
  'overflow': 'clip',
  'interpolate-size': 'allow-keywords',
  'transition': 'width 160ms ease-out, height 160ms ease-out',
})
rules('.StableCell > .StableCell-content', { 'display': 'flow-root', 'min-width': '0' })

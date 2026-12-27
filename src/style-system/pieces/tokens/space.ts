/**
 * 通用间距和外边距的基础 Token。
 *
 * 按当前尺寸状态缩放并吸附，各自支持独立覆盖。
 *
 * 组件内部的间距与组件之间的留白可以分别调整。
 */
import { token } from '../../token'
import { contextSize } from './context'
import { multiply } from '../functions/calc'
import { toNearestSpace } from '../functions/space'

/** 基础间距。局部尺寸另在实际消费位置换算。 */
export const baseSpace = token('8px', {
  name: 'base-space',
  address: ':root',
})

/** 基础外边距。流内留白使用独立的外边距基准。 */
export const baseMargin = token('8px', {
  name: 'base-margin',
  address: ':root',
})

/** 视口宽度在 360px 至 1440px 区间的进度。 */
export const fluidProgress = token('progress(100vw, 360px, 1440px)', {
  name: 'fluid-progress',
  address: ':root',
})

/** 基准值保留在根上，带尺寸的间距在使用位置按当地环境计算。 */
export const sizedSpace = contextSize({
  small: toNearestSpace(multiply(baseSpace, 1 / 2)),
  large: toNearestSpace(multiply(baseSpace, 4 / 3)),
  xlarge: toNearestSpace(multiply(baseSpace, 2)),
}, baseSpace)

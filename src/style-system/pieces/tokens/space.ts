/**
 * 通用间距和外边距的基础 Token。
 *
 * 按当前尺寸状态缩放并吸附，各自支持独立覆盖。
 *
 * 组件内部的间距与组件之间的留白可以分别调整。
 */
import { token } from '../../token'
import { whenSmall, whenLarge, whenXlarge } from '../conditions/profile'
import { multiply } from '../functions/calc'
import { toNearestSpace, toNearestMargin } from '../functions/space'

/** 基础间距。尺寸状态先按比例缩放，再按通用间距曲线吸附。 */
export const baseSpace = token('8px', {
  name: 'base-space',
  address: ':root',
  state: [
    [whenSmall,  base => toNearestSpace(multiply(base, 1 / 2))],
    [whenLarge,  base => toNearestSpace(multiply(base, 4 / 3))],
    [whenXlarge, base => toNearestSpace(multiply(base, 2))],
  ],
})

/** 基础外边距。尺寸状态先按比例缩放，再按外边距曲线吸附。 */
export const baseMargin = token('8px', {
  name: 'base-margin',
  address: ':root',
  state: [
    [whenSmall,  base => toNearestMargin(multiply(base, 1 / 2))],
    [whenLarge,  base => toNearestMargin(multiply(base, 4 / 3))],
    [whenXlarge, base => toNearestMargin(multiply(base, 2))],
  ],
})

/** 视口宽度在 360px 至 1440px 区间的进度。 */
export const fluidProgress = token('progress(100vw, 360px, 1440px)', {
  name: 'fluid-progress',
  address: ':root',
})

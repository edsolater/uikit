/** 控件尺寸基准。 */
import { token } from '../../token'
import { multiply } from '../functions/calc'
import { contextSize } from './context'

export const controlSize = token('48px', {
  name: 'control-size',
  address: ':root',
})

/** 控件在自身地址按尺寸选择高度，局部基准仍可覆盖。 */
export const sizedControl = multiply(
  controlSize,
  contextSize({
    small: 2 / 3,
    normal: 1,
    large: 4 / 3,
    xlarge: 5 / 3,
  }),
)

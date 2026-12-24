/** 控件尺寸基准。 */
import { token } from '../../token'
import { multiply } from '../functions/calc'
import { isSmall, isLarge, isXlarge } from '../conditions/profile'

export const controlSize = token('48px', {
  name: 'control-size',
  address: ':root',
  state: [
    [isSmall, base => multiply(base, 2 / 3)],
    [isLarge, base => multiply(base, 4 / 3)],
    [isXlarge, base => multiply(base, 5 / 3)],
  ],
})

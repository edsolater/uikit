/** 圆角基准及相对尺寸状态；具体组件的固定外形由组件定义。 */
import { token } from '../../token'
import { multiply } from '../functions/calc'
import { isSmall, isLarge, isXlarge } from '../conditions/profile'

export const baseRadius = token('4px', {
  name: 'base-radius',
  address: ':root',
  state: [
    [isSmall, base => multiply(base, 1 / 2)],
    [isLarge, base => multiply(base, 2)],
    [isXlarge, base => multiply(base, 3)],
  ],
})

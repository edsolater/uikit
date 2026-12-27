/** 圆角基准及相对尺寸状态；具体组件的固定外形由组件定义。 */
import './context'
import { token } from '../../token'
import { multiply } from '../functions/calc'

export const baseRadius = token('4px', {
  address: ':root',
  name: 'base-radius',
  state: {
    small: base => multiply(base, 1 / 2),
    large: base => multiply(base, 2),
    xlarge: base => multiply(base, 3),
  },
})

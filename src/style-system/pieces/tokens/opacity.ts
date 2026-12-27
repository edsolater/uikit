/** 不透明度基准及相对的强调、禁用状态。 */
import './context'
import { token } from '../../token'
import { multiply } from '../functions/calc'

export const baseOpacity = token(1, {
  address: ':root',
  name: 'base-opacity',
  state: {
    disabled: base => multiply(base, 0.48),
    soft: base => multiply(base, 0.72),
  },
})

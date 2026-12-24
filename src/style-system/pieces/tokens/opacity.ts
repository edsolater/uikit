/** 不透明度基准及相对的强调、禁用状态。 */
import { token } from '../../token'
import { multiply } from '../functions/calc'
import { isDisabled } from '../conditions/interaction'
import { isSoft } from '../conditions/profile'

export const baseOpacity = token(1, {
  name: 'base-opacity',
  address: ':root',
  state: [
    [isDisabled, base => multiply(base, 0.48)],
    [isSoft, base => multiply(base, 0.72)],
  ],
})

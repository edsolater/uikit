/** 不透明度基准及表单控件的局部反馈。 */
import './context'
import { atom, token } from '../../token'
import { multiply } from '../functions/calc'

export const baseOpacity = token(1, {
  address: ':root',
  name: 'base-opacity',
})

/** 控件在自身位置响应弱强调与禁用，二者同时成立时优先表达禁用。 */
export const controlOpacity = atom(baseOpacity, {
  soft: base => multiply(base, 0.72),
  disabled: base => multiply(base, 0.48),
})

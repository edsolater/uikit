/** 字号与字重基准；尺寸状态和消费处的相对取值直接从基准派生。 */
import { token } from '../../token'
import { contextSize } from './context'

export const textSize = token('16px', {
  name: 'text-size',
  address: ':root',
})

export const fontWeight = token(400, {
  name: 'font-weight',
  address: ':root',
})

/** 字号在使用位置换算，既能复用倍率，也能替换字号基准。 */
export const textSizeScale = contextSize({ small: 7 / 8, normal: 1, large: 5 / 4, xlarge: 3 / 2 })

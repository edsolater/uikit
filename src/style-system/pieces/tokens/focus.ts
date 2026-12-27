/**
 * 焦点轮廓的样式变量。
 *
 * 定义焦点尺寸、间距，以及当前作用域的语气边缘配色。
 *
 * 焦点表达式保留颜色变量引用，使局部配色继续生效。
 */
import { token, type TokenAddress } from '../../token'
import type { JSSValuable } from '../../content'
import { joinTokens } from '../token-factory/list'
import './context'
import { baseSpace } from './space'
import { baseBorderWidth } from './boundary'
import { multiply } from '../functions/calc'
import { allocateVariableName } from '../../custom-property-names'

/**
 * 生成匹配 :focus-visible 时显示的轮廓。
 * @param color - 轮廓颜色，默认沿用文字颜色
 * @param address - 声明轮廓的位置
 * @returns 默认无轮廓的样式 Token
 * @example
 * focusOutline('blue') // 需要显示焦点提示时，用蓝色轮廓
 */
export const focusOutline = (
  color: JSSValuable = 'currentColor',
  address?: TokenAddress,
) =>
  token('none', {
    name: allocateVariableName({ prefixName: 'focus-outline' }),
    address,
    // 轮廓读取调用者选择的轮廓颜色，使 danger 等局部声明继续生效。
    state: {
      focusVisible: joinTokens([multiply(baseBorderWidth, 2), 'solid', color], 'in-sequence'),
    },
  })
export const focusOffset = token('0px', {
  name: 'focus-offset',
  state: { focusVisible: multiply(baseSpace, 1 / 4) },
})

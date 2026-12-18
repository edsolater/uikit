/**
 * CSS 数值计算的内容组织。
 *
 * 组合操作数，在输出阶段生成 CSS 算术表达式。
 *
 * 变化回调和其他内容组合使用同一份 CSS 算术语义。
 */
import { token, type Token, type TokenInput } from '../../token'

/**
 * 延迟生成 calc 乘法，数值与单位由浏览器解释。
 * @param amount - 原始数量
 * @param factor - 倍数
 * @returns 表示乘积的样式值
 */
export const multiply = (
  amount: TokenInput,
  factor: TokenInput,
): Token<[TokenInput, TokenInput]> => calculate(amount, factor, '*')

/**
 * 延迟生成 calc 加法，数值与单位由浏览器解释。
 * @param amount - 原始数量
 * @param change - 加上的量
 * @returns 表示和的样式值
 */
export const add = (
  amount: TokenInput,
  change: TokenInput,
): Token<[TokenInput, TokenInput]> => calculate(amount, change, '+')

/**
 * 保存两侧操作数与依赖，在输出时生成 calc 文本。
 * @param amount - 左操作数
 * @param change - 右操作数
 * @param operator - 加法或乘法
 * @returns 延迟求值的算式
 * @example
 * calculate('8px', 2, '*').toCSSString() // 'calc(8px * 2)'
 */
const calculate = (
  amount: TokenInput,
  change: TokenInput,
  operator: '+' | '*',
): Token<[TokenInput, TokenInput]> =>
  token<[TokenInput, TokenInput]>([amount, change], {
    // 把两侧的值拼成 calc 表达式
    toCSSString: ([amount, change], resolve) => {
      const left = resolve(amount)
      const right = resolve(change)
      return left === undefined || right === undefined
        ? undefined
        : `calc(${left} ${operator} ${right})`
    },
  })

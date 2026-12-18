/** 保存有序的 CSS 值，编译时解析并拼接各项。 */
import { contentDataToCSSString } from '../../content'
import { isToken, token, type Token, type TokenData } from '../../token/core'

/** 识别空格拼接创建的 Token，供 Key 读取原始方向值。 */
const sequences = new WeakSet<Token>()

/**
 * 保存有序输入，编译时拼接已解析的值。默认采用 CSS 逗号列表，也可选择空格序列或指定分隔符。
 *
 * @example
 * joinTokens(['8px', '24px'], 'in-sequence').toCSSString() // '8px 24px'
 * @param items - 按输出顺序排列的值
 * @param options - 列表格式或分隔符
 * @returns 拼接样式值的 Token
 */
export function joinTokens(
  items: TokenData[],
  options: 'in-list' | 'in-sequence' | { separator: string } = 'in-list',
) {
  if (options === 'in-list') return token(items)
  const separator = options === 'in-sequence' ? ' ' : options.separator
  if (separator === ',') return token(items)
  const value = token(items, {
    toCSSString: (content, resolve) =>
      contentDataToCSSString(content, resolve, separator),
  })
  if (separator === ' ') sequences.add(value)
  return value
}

/**
 * 按原顺序拆开空格分隔的序列，遇到嵌套序列继续展开。
 * @param value - 要拆开的样式值
 * @returns 各个组成项，非序列值返回 undefined
 * @example
 * const block = token('8px')
 * sequenceParts(joinTokens([block, '24px'], 'in-sequence')) // [block, '24px']
 */
export function sequenceParts(value: unknown): TokenData[] | undefined {
  if (isToken(value) && sequences.has(value) && Array.isArray(value.default))
    return value.default.flatMap(part => sequenceParts(part) ?? [part])
}

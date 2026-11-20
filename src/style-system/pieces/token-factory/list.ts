/** 保存有序的 CSS 值，编译时解析并拼接各项。 */
import { contentDataToCSSString } from '../../content'
import { isToken, token, type Token, type TokenData } from '../../token/core'

/** 识别空格拼接创建的 Token，供 Key 读取原始方向值。 */
const sequences = new WeakSet<Token>()

/**
 * 保存有序输入，编译时拼接已解析的值。默认采用 CSS 逗号列表，也可选择空格序列或指定分隔符。
 *
 * @example joinTokens(['8px', '24px'], 'in-sequence')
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
 * 按原顺序返回空格序列的组成项，嵌套序列会展开。Key 可以据此把各项分给对应的 CSS 属性。
 *
 * @example
 * const block = token('8px')
 * sequenceParts(joinTokens([block, '24px'], 'in-sequence')) // [block, '24px']
 */
export function sequenceParts(value: unknown): TokenData[] | undefined {
  if (isToken(value) && sequences.has(value) && Array.isArray(value.default))
    return value.default.flatMap(part => sequenceParts(part) ?? [part])
}

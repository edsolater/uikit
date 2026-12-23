/** 保存有序的 CSS 值，编译时解析并拼接各项。 */
import { isObjectLike } from '@edsolater/fnkit'
import {
  contentDataToCSSString,
  contentDependencies,
  createJSSContent,
  type JSSValue,
} from '../../content'
import type { TokenData } from '../../token/core'

/** 空格序列的原始项，供方向属性拆分。 */
const sequences = new WeakMap<object, TokenData[]>()

/**
 * 保存有序输入，编译时拼接已解析的值。默认采用 CSS 逗号列表，也可选择空格序列或指定分隔符。
 *
 * @example
 * const value = joinTokens(['8px', '24px'], 'in-sequence')
 * if (hasJSSContentOutput(value)) value.toCSSString() // '8px 24px'
 * @param items - 按输出顺序排列的值
 * @param options - 列表格式或分隔符
 * @returns 拼接样式值的表达式
 */
export function joinTokens(
  items: TokenData[],
  options: 'in-list' | 'in-sequence' | { separator: string } = 'in-list',
): JSSValue {
  const separator =
    options === 'in-sequence'
      ? ' '
      : options === 'in-list' || options.separator === ','
        ? ', '
        : options.separator
  const value = createJSSContent(
    resolve => contentDataToCSSString(items, resolve, separator),
    () => contentDependencies(items),
  )
  if (separator === ' ') sequences.set(value, items)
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
  return isObjectLike(value)
    ? sequences.get(value)?.flatMap(part => sequenceParts(part) ?? [part])
    : undefined
}

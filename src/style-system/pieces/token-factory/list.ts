/** 保存有序的 CSS 值。编译时解析各项，再用逗号或空格拼接。 */
import { arraySequenceToCSSString } from '../../content'
import { isToken, token, type Token, type TokenData } from '../../token/core'

/** 识别 valueSequence 创建的 Token，普通 Token 的数组也可能采用其他格式。 */
const sequences = new WeakSet<Token>()

/**
 * 按原顺序返回空格序列的组成项，嵌套序列会展开。Key 可以据此把各项分给对应的 CSS 属性。
 *
 * @example
 * const block = token('8px')
 * valueSequenceParts(valueSequence(block, '24px')) // [block, '24px']
 */
export function valueSequenceParts(value: unknown): TokenData[] | undefined {
  if (isToken(value) && sequences.has(value) && Array.isArray(value.default))
    return value.default.flatMap(part => valueSequenceParts(part) ?? [part])
}

/**
 * 将各项解析成 CSS 值，再用逗号拼接。
 *
 * @example
 * rules('.Example', { 'transition-property': valueList('opacity', 'transform') })
 * // 输出 transition-property: opacity, transform;
 */
export function valueList(...items: TokenData[]) {
  return token(items)
}

/**
 * 把各项保存到一个 Token。编译时分别取到每项的 CSS 值，再用空格拼接。
 *
 * @example
 * const block = token('8px')
 * const inline = token('24px')
 * rules('.Example', { padding: valueSequence(block, inline) })
 * // 输出 padding: 8px 24px;
 */
export function valueSequence(...items: TokenData[]) {
  const value = token(items, { toCSSString: arraySequenceToCSSString })
  sequences.add(value)
  return value
}

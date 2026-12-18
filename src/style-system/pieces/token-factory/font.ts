/** 字体简写配置。 */

import { token, type Token, type TokenInput } from '../../token'

export interface FontParts {
  style?: TokenInput
  weight?: TokenInput
  size: TokenInput
  lineHeight?: TokenInput
  family: TokenInput
}

/**
 * 延迟生成字体简写。
 * @param parts - 字号、字体族和可选字形参数
 * @returns 字体简写 Token
 * @example
 * fontValue({ size: '16px', family: 'serif' }) // 声明字号和字体族
 */
export function fontValue(parts: FontParts): Token<FontParts> {
  return token<FontParts>(parts, {
    // 收集字体简写使用的值
    dependencies: parts => [
      parts.style,
      parts.weight,
      parts.size,
      parts.lineHeight,
      parts.family,
    ],
    // 按简写顺序拼接字体，行高跟在字号后
    toCSSString: (parts, resolve) => {
      const style = resolve(parts.style)
      const weight = resolve(parts.weight)
      const size = resolve(parts.size)
      const leading = resolve(parts.lineHeight)
      const family = resolve(parts.family)
      if (size === undefined || family === undefined) return undefined
      return [
        style,
        weight,
        leading === undefined ? size : `${size}/${leading}`,
        family,
      ]
        .filter(part => part !== undefined)
        .join(' ')
    },
  })
}

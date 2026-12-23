/** 字体简写配置。 */

import { createJSSContent, type JSSValue, type JSSValuable } from '../../content'

export interface FontParts {
  style?: JSSValuable
  weight?: JSSValuable
  size: JSSValuable
  lineHeight?: JSSValuable
  family: JSSValuable
}

/**
 * 延迟生成字体简写。
 * @param parts - 字号、字体族和可选字形参数
 * @returns 字体简写表达式
 * @example
 * fontValue({ size: '16px', family: 'serif' }) // 声明字号和字体族
 */
export function fontValue(parts: FontParts): JSSValue {
  return createJSSContent(
    // 字号和字体族都齐全时才输出简写。有行高时与字号合成 16px/1.5 这样的写法。
    resolve => {
      const fontSize = resolve(parts.size)
      const leading = resolve(parts.lineHeight)
      const fontFamily = resolve(parts.family)
      if (fontSize === undefined || fontFamily === undefined) return undefined
      return [
        resolve(parts.style),
        resolve(parts.weight),
        leading === undefined ? fontSize : `${fontSize}/${leading}`,
        fontFamily,
      ]
        .filter(part => part !== undefined)
        .join(' ')
    },
    () => [parts.style, parts.weight, parts.size, parts.lineHeight, parts.family],
  )
}

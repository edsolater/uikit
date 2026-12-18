/** 纵轴平移表达式；距离作为依赖引用，不继承其 Token 定义。 */
import { token, type Token, type TokenInput } from '../../token'

/**
 * 延迟解析距离并生成纵轴平移。
 * @param distance - 向下为正的平移距离
 * @returns 表示纵向偏移的样式值
 */
export function translateY(distance: TokenInput): Token<[TokenInput]> {
  return token<[TokenInput]>([distance], {
    // 距离可用时才输出 CSS 函数
    toCSSString: ([distance], resolve) => {
      const text = resolve(distance)
      return text === undefined ? undefined : `translateY(${text})`
    },
  })
}

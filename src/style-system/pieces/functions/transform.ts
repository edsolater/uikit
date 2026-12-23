/** 纵轴平移表达式；距离作为依赖引用，不继承其 Token 定义。 */
import { createJSSContent, type JSSValue, type JSSValuable } from '../../content'

/**
 * 延迟解析距离并生成纵轴平移。
 * @param distance - 向下为正的平移距离
 * @returns 表示纵向偏移的样式值
 */
export function translateY(distance: JSSValuable): JSSValue {
  return createJSSContent(
    // 距离缺值时省略平移，避免生成空的 translateY()。
    resolve => {
      const text = resolve(distance)
      return text === undefined ? undefined : `translateY(${text})`
    }, [distance])
}

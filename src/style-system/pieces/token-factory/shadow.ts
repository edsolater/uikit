/** CSS 阴影内容。 */
import { createJSSContent, type JSSValue, type JSSValuable } from '../../content'

/** 单层阴影配置。 */
export interface ShadowShape {
  x: JSSValuable
  y: JSSValuable
  blur?: JSSValuable
  spread?: JSSValuable
  color?: JSSValuable
  inset?: boolean
}

/**
 * 延迟生成单层阴影。
 * @param shape - 偏移、模糊、扩散和颜色
 * @returns 单层阴影表达式
 * @example
 * shadowValue({ x: 0, y: '2px' }) // 阴影向下偏移 2px
 */
export function shadowValue(shape: ShadowShape): JSSValue {
  return createJSSContent(
    // 两个方向的偏移都齐全时才输出阴影。仅指定扩散时补上零模糊。
    resolve => {
      const horizontal = resolve(shape.x)
      const vertical = resolve(shape.y)
      if (horizontal === undefined || vertical === undefined) return undefined
      const radius = resolve(shape.spread)
      return [
        shape.inset ? 'inset' : undefined,
        horizontal,
        vertical,
        resolve(shape.blur) ?? (radius === undefined ? undefined : '0'),
        radius,
        resolve(shape.color),
      ]
        .filter(part => part !== undefined)
        .join(' ')
    },
    () => [shape.x, shape.y, shape.blur, shape.spread, shape.color],
  )
}

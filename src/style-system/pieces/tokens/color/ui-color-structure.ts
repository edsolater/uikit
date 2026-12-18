/** 将 Color System 颜色材料转换为可声明、引用的 Token。 */
import { type Token, type TokenAddress, token } from '../../../token'
import type { ColorMaterial } from '@/color-system'
import { oklch } from '../../functions/oklch'

/**
 * 将 Color System 的颜色创建为可声明、引用的 JSS Token。
 * @example
 * // 用纸色定义表面 Token，由消费处自动建立 CSS 定义。
 * const surface = toColorToken(paper, 'example-surface')
 * rules('.Paper', { 'background-color': surface })
 * @param color - 颜色系统中的材料
 * @param name - 样式变量名
 * @param address - 定义颜色的条件位置
 * @returns 可在样式中引用的颜色 Token
 */
export function toColorToken(
  color: ColorMaterial,
  name: string,
  address?: TokenAddress,
): Token {
  return token(oklch({ ...color.base, alpha: color.alpha }), { name, address })
}

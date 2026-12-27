/** 共享主题颜色来源与线条转换；具体组件引用来源并保留自己的颜色加工。 */
import { allocateVariableName } from '../../../custom-property-names'
import { token, type Token } from '../../../token'
import type { JSSValuable } from '../../../content'
import { colorMix } from '../../functions/color-mix'
import { paperColor, inkColor } from './palette'

/** 组件默认承载面的全局来源；组件可引用并保留自己的交互加工。 */
export const surfaceColor = token(paperColor, 'surface-color')

/** 普通文字与图标的全局内容来源；组件可在自身作用域覆盖。 */
export const contentColor = token(inkColor, 'content-color')

/** 多个线条共用的混合强度，可在全局或具体作用域声明。 */
export const lineStrength = token(0.18, {
  name: 'line-strength',
  address: ':root',
})

/**
 * 按线条强度把基础色和透明色混合，沿用基础色的声明位置。
 * 状态、主题与按需资源通过真实内容引用取得，来源本身不变。
 * @param base - 提供原始颜色的 Token
 * @returns 随共享强度变化的线条颜色
 */
export const lineColor = (base: Token<JSSValuable>): Token =>
  token(colorMix([base, lineStrength], 'transparent'), {
    name: allocateVariableName({ prefixName: `${base.name}-line` }),
    address: base.address,
    registration: base.registration,
  })

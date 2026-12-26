/** 在宿主上应用一种表面材质。 */
import type { DeclarationObject } from '../../../rule'
import { frostedAcrylic, type FrostedAcrylicOptions } from '../surface-material/frostedAcrylic'

/** 只写材质名采用完整默认值，对象写法可单独调整参数。 */
export type MaterialOptions = 'frostedAcrylic' | ({ name: 'frostedAcrylic' } & FrostedAcrylicOptions)

/**
 * 为元素选择一种表面材质，控制透光、模糊和纹理。
 * 磨砂亚克力使用背景图层、背景滤镜和两个伪元素，随宿主圆角变化。
 *
 * 默认排第 6 位。在 boundary 之后、paint 之前，先描述整个表面的质感，再补充配色。
 * @param options - 材质名或带名称的配方
 * @returns 材质声明，宿主底色和圆角可分别由 paint 和 boundary 提供
 * @example
 * rules('.Panel', material('frostedAcrylic')) // 背景呈现默认磨砂效果
 * rules('.Overlay', material({ name: 'frostedAcrylic', blur: '24px' })) // 背景模糊半径为 24px
 */
export function material(options: MaterialOptions): DeclarationObject {
  return frostedAcrylic(options === 'frostedAcrylic' ? undefined : options)
}

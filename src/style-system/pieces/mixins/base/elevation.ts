/** 用阴影与整体不透明度表达视觉层次。 */
import type { MayEnum } from '@edsolater/fnkit'
import { isJSSContent, type JSSValuable } from '../../../content'
import type { Declarations } from '../../../rule'
import { $boxShadow, $opacity } from '../../../key-registry'
import { joinTokens } from '../../token-factory/list'
import { baseShadow, baseShadowSmall, baseShadowLarge } from '../../tokens/shadow'

/** 主题层次、单层阴影或多层阴影。 */
type Shadow = MayEnum<'subtle' | 'raised' | 'floating' | 'none'> | Exclude<JSSValuable, number | string> | JSSValuable[]

/** 只设置阴影时可直接传阴影值。 */
export type ElevationOptions = Shadow | {
  /** 阴影表达离开表面的高度，none 取消阴影。 */
  shadow?: Shadow
  /** 元素、子内容与阴影合成后的不透明度，0 完全透明，1 保留原有透明度。 */
  opacity?: JSSValuable
}

/**
 * 将层次预设换成主题阴影。
 * @param shadow - 主题层次或自定义阴影
 * @returns 预设对应的主题值或自定义阴影，多层阴影按传入顺序排列
 * @example
 * resolveShadow('raised') // 返回 baseShadow
 */
function resolveShadow(shadow: Shadow): JSSValuable {
  if (shadow === 'subtle') return baseShadowSmall
  if (shadow === 'raised') return baseShadow
  if (shadow === 'floating') return baseShadowLarge
  return Array.isArray(shadow) ? joinTokens(shadow) : shadow
}

/**
 * 控制元素的视觉层次。阴影表现高度，整体不透明度让元素连同内容和阴影一起淡化。
 * 单独改变前景色或背景色的透明度交给 paint。
 *
 * 默认排第 1 位。先交代整个元素在画面中的层次，再用 paint 说明局部配色。
 * @param options - 阴影简写，或分别设置 shadow 和 opacity，省略的项保留已有样式
 * @returns 所选的阴影和整体不透明度声明
 * @example
 * rules('.Panel', elevation('raised')) // 使用常规主题阴影
 * rules('.Hint', elevation({ opacity: 0.6 })) // 整体淡化，保留现有阴影
 * rules('.Preview', elevation({ shadow: 'floating', opacity: 0.8 })) // 连同大号阴影一起淡化
 */
export function elevation(options?: ElevationOptions): Declarations {
  const { shadow, opacity } = typeof options === 'object' && !Array.isArray(options) && !isJSSContent(options)
    ? options
    : { shadow: options }
  return [[$boxShadow, resolveShadow(shadow)], [$opacity, opacity]]
}

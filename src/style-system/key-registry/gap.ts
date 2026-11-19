/**
 * 项目间距的属性目标。
 *
 * 定义布局项目之间的行/列间距；不绘制分隔线。
 *
 * 让同一用途的声明在一处查找与维护。
 */
import { directionalKey, isLiteralLength, key } from '@/style-system/key-definition'

export const $columnGap = key('column-gap')

export const $rowGap = key('row-gap')

/** 设置行间距和列间距，省略第二项时沿用第一项。 */
export const $gap = directionalKey(
  'gap',
  [$rowGap, $columnGap],
  value => value === 'normal' || isLiteralLength(value),
)

/** 项目间距的 CSS 原名与具名 Key 对应表。 */
export const gapKeys = {
  'column-gap': $columnGap,
  'gap': $gap,
  'row-gap': $rowGap,
}

/**
 * Board 的输入与实例控制协议。
 *
 * 在同一处声明承载材质、容纳尺度和原生根的关联。
 *
 * 组件实现按这份输入契约创建内容。
 */
import {
  type KitProps,
  type KitController,
  type KitRegistryOf,
} from '../../tools/kit'
import type { PivSupportedElementTag } from '../../Piv/domMap'
import type { VariantProps } from '../utils/parseVariantProps'
import type { Board } from './Board'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Board'

/** 材质与容纳尺度是独立互斥分组。 */
export const boardVariantGroups = [
  { groupName: 'variant', candidates: ['soft', 'solid'] },
  { groupName: 'size', candidates: ['small', 'large', 'xlarge'] },
] as const

/** 承载材质的确定描述与动态选择。 */
export type BoardVariantProps = VariantProps<
  'variant',
  (typeof boardVariantGroups)[0]['candidates'][number]
>
/** 承载内部空间的确定描述与动态选择。 */
export type BoardSizeProps = VariantProps<
  'size',
  (typeof boardVariantGroups)[1]['candidates'][number]
>

/** 原生根、材质和容纳尺度，引用保留同一 Tag 的控制协议。 */
export type BoardProps<Tag extends PivSupportedElementTag = 'div'> = KitProps<{
  props: BoardProps<Tag>
  controller: BoardController<Tag>
  domTag: Tag
}> & BoardVariantProps & BoardSizeProps

/** 指定原生根的承载实例控制。 */
export interface BoardController<
  Tag extends PivSupportedElementTag = 'div',
> extends KitController<{ props: BoardProps<Tag> }> {}

/** 异构节点的实例集合。 */
export type BoardControllerRegistry = KitRegistryOf<typeof Board>

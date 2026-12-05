/**
 * Card 的输入与实例控制协议。
 *
 * 复用 Board 的材质与尺度，为独立信息体声明自己的节点与引用。
 *
 * 字段定义紧邻输入声明，组件实现按这份契约创建内容。
 */
import type { KitProps, KitController } from '../../tools/kit'
import type { PivSupportedElementTag } from '../../Piv/domMap'
import {
  boardPropDefinition,
  type BoardControllerRegistry,
  type BoardPropDefinition,
  type BoardVariantProps,
  type BoardSizeProps,
} from '../Board/Board.prop'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Card'

/** 独立信息体的材质选择。 */
export type CardVariantProps = BoardVariantProps
/** 独立信息体的容纳尺度。 */
export type CardSizeProps = BoardSizeProps

/** 独立信息体的原生根、材质及尺度。 */
export type CardProps = KitProps<{
  controller: CardController
  domTag: PivSupportedElementTag
}> &
  CardVariantProps &
  CardSizeProps & {
    // 自有输入
  }

/** Card 沿用承载字段读取协议。 */
export type CardPropDefinition = BoardPropDefinition
/** Card 的字段定义，与自身实例控制配对。 */
export const cardPropDefinition: CardPropDefinition = { ...boardPropDefinition }

/** 控制一张 Card 的输入。 */
export type CardController = KitController<{
  props: CardProps
  propDefinition: CardPropDefinition
}>

/** 批量控制多张 Card 时，沿用 Board 的共有字段范围。 */
export type CardRegistryController = BoardControllerRegistry[number]

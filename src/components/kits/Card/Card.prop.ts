/**
 * Card 的输入与实例控制协议。
 *
 * 复用 Board 的材质与尺度，为独立信息体声明自己的节点与引用。
 *
 * 组件实现按这份输入契约创建内容。
 */
import type { KitProps, KitController } from '../../tools/kit'
import type { PivSupportedElementTag } from '../../Piv/domMap'
import {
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
  props: CardProps
  controller: CardController
  domTag: PivSupportedElementTag
}> &
  CardVariantProps &
  CardSizeProps & {
    // 自有输入
  }

/** 控制一张 Card 的输入。 */
export type CardController = KitController<{ props: CardProps }>

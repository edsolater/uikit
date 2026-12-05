/**
 * Card 为项目、账户摘要等可独立辨认的对象提供视觉承载。
 *
 * 以独立信息体身份复用 Board 材质，默认块排版并裁剪首尾外边距。
 *
 * 内容排列由调用方组合 Flow 或 Grid，承载材质保持同源。
 */
import { kit, type KitComponent } from '../../tools/kit'
import { renderBoard } from '../Board/Board'
import { boardVariantGroups } from '../Board/Board.prop'
import {
  componentName,
  cardPropDefinition,
  type CardProps,
  type CardController,
  type CardPropDefinition,
  type CardRegistryController,
} from './Card.prop'
import './Card.style'

/**
 * 独立信息单元默认使用普通容器。整卡触发主操作时使用 `as="button"`，
 * 整卡导航时使用 `as="a"`。附属于附近内容的状态说明使用 Text 或标题的 `description`。
 */
export const Card: KitComponent<{
  props: CardProps
  controller: CardController
  registryController: CardRegistryController
}> = kit<CardProps, CardController, CardPropDefinition>(
  {
    name: componentName,
    componentDescription: '组织独立信息',
    propDefinition: cardPropDefinition,
    variantGroups: boardVariantGroups,
  },
  (props, { name }) => renderBoard(props, 'Board ' + name),
)

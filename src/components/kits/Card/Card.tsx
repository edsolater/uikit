/**
 * Card 为项目、账户摘要等可独立辨认的对象提供视觉承载。
 *
 * 复用 Board 材质，默认采用块排版，保留内容首尾的外边距。
 *
 * 内容排列由调用方组合 Flex 或 Grid，承载材质保持同源。
 */
import { kit } from '../../tools/kit'
import { renderBoard } from '../Board/Board'
import { boardVariantGroups } from '../Board/Board.prop'
import {
  componentName,
  type CardProps,
} from './Card.prop'
import './Card.style'

/**
 * 独立信息单元默认使用普通容器。整卡触发主操作时使用 `as="button"`，
 * 整卡导航时使用 `use={link({ href })}` 包裹卡片。附属于附近内容的状态说明使用 Text 或标题的 `description`。
 */
export const Card = kit<CardProps>(
  {
    name: componentName,
    componentDescription: '组织独立信息',
    variantGroups: boardVariantGroups,
  },
  (props, { name }) => renderBoard(props, 'Board ' + name),
)

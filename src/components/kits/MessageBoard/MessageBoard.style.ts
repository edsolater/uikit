/**
 * 消息反馈的语义边界材质。
 *
 * 从 Board 的公开边界材料派生语气颜色。
 *
 * 差异只作用当前根，不改动承载的内部布局或其他实例。
 */
import { componentName } from './MessageBoard.prop'
import { baseBorderWidth, rules, stateCondition, token, margin } from '@/style-system'
import { joinTokens } from '@/style-system/pieces/token-factory/list'
import { boardBorder } from '../Board/Board.style'

const border = token(boardBorder, {
  name: 'message-board-border',
  state: [
    [stateCondition('&[data-tone="error"]'), joinTokens([baseBorderWidth, 'solid', '#dc2626'], 'in-sequence')],
    [stateCondition('&[data-tone="success"]'), joinTokens([baseBorderWidth, 'solid', '#16a34a'], 'in-sequence')],
    [stateCondition('&[data-tone="warning"]'), joinTokens([baseBorderWidth, 'solid', '#d97706'], 'in-sequence')],
  ],
})

rules(`.${componentName}`, [
  margin(),
  {
    border,
    'overflow-wrap': 'anywhere',
  },
])

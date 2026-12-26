/**
 * 消息反馈的语义边界材质。
 *
 * 从 Board 的公开边界材料派生语气颜色。
 *
 * 差异只作用当前根，不改动承载的内部布局或其他实例。
 */
import { componentName } from './MessageBoard.prop'
import { rules, space, boundary, contentText, stateCondition, baseBorderWidth, token } from '@/style-system'
import { joinTokens } from '@/style-system/pieces/token-factory/list'
import { boardBorder } from '../Board/Board.style'

const isError = stateCondition('&[data-tone="error"]')
const isSuccess = stateCondition('&[data-tone="success"]')
const isWarning = stateCondition('&[data-tone="warning"]')

const border = token(boardBorder, {
  name: 'message-board-border',
  state: {
    [isError]: joinTokens([baseBorderWidth, 'solid', '#dc2626'], 'in-sequence'),
    [isSuccess]: joinTokens([baseBorderWidth, 'solid', '#16a34a'], 'in-sequence'),
    [isWarning]: joinTokens([baseBorderWidth, 'solid', '#d97706'], 'in-sequence'),
  },
})

rules(`.${componentName}`, [
  space({ margin: 1 }),
  boundary({ border }),
  contentText({ overflowWrap: 'anywhere' }),
])

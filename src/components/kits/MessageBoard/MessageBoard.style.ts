/**
 * 消息反馈的语义边界材质。
 *
 * 从 Board 的公开边界材料派生语气颜色。
 *
 * 差异只作用当前根，不改动承载的内部布局或其他实例。
 */
import { componentName } from './MessageBoard.prop'
import { rules, space, boundary, contentText, baseBorderWidth, token, joinTokens } from '@/style-system'
import { boardBorder } from '../Board/Board.style'

/** 当前消息根的反馈语气，默认 info，error、success、warning 分别调整边界颜色。 */
const messageTone = token('info', { name: 'message-tone', address: `.${componentName}` })

const border = token(boardBorder, {
  name: 'message-board-border',
  state: {
    [messageTone]: {
      error: joinTokens([baseBorderWidth, 'solid', '#dc2626'], 'in-sequence'),
      success: joinTokens([baseBorderWidth, 'solid', '#16a34a'], 'in-sequence'),
      warning: joinTokens([baseBorderWidth, 'solid', '#d97706'], 'in-sequence'),
    },
  },
})

rules(`.${componentName}`, [
  space({ margin: 1 }),
  boundary({ border }),
  contentText({ overflowWrap: 'anywhere' }),
])

/**
 * 消息反馈信息体。
 *
 * 将反馈内容交给 Board 承载，按语气提供通知或警报语义。
 *
 * 消息意义与底层材质分离，不复制承载实现。
 */
import { Board } from '../Board/Board'
import { kit } from '../../tools/kit'
import {
  componentName,
  type MessageBoardProps,
} from './MessageBoard.prop'
import { val } from '@/foundation'
import { declareTokenStyles } from '@/style-system'

import './MessageBoard.style'

/**
 * 面向操作结果的可访问反馈，不承担普通内容卡片职责。
 */
export const MessageBoard = kit<MessageBoardProps>(
  {
    name: componentName,
    componentDescription: '呈现操作结果反馈',
  },
  // 用紧凑面板显示消息
  (props, { name }) => (
    <Board
      shadowProps={props}
      small
      class={name}
      style={declareTokenStyles({ 'message-tone': props.tone })}
      htmlProps={{
        'data-tone': props.tone,
        role: val(props.tone) === 'error' ? 'alert' : 'status',
      }}
    >
      {props.children}
    </Board>
  ),
)

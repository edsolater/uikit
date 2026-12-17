/**
 * MessageBoard 的输入与实例控制声明。
 *
 * 声明反馈语气与消息内容，承载样式由 Board 复用。
 *
 * 渲染行为由同名组件实现，样式仍归所属样式文件。
 */
import type { Source, JSX } from '@/foundation'

import {
  type KitProps,
  type KitController,
} from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'MessageBoard'

/** MessageBoard 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type MessageBoardProps = KitProps<{
  props: MessageBoardProps
  controller: MessageBoardController
  children?: JSX.Element
}> & {
  tone?: Source<'info' | 'success' | 'warning' | 'error' | undefined>
}

/** 控制反馈语气、内容及承载节点输入。 */
export interface MessageBoardController extends KitController<{ props: MessageBoardProps }> {}

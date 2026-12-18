/**
 * Droppable 的统一输入材料。
 *
 * 页面内 Pointer 拖动提供 payload 与来源元素；系统外部拖放提供 DataTransfer、文件和
 * 原生 DragEvent。kind 让接收端先辨别来源，再读取该来源成立的材料。
 */
import type { InternalDrag } from '../../dragSession'

interface DropContextBase {
  files: File[]
  items: DataTransferItem[]
  types: string[]
  target: HTMLElement
}

/** 页面内 Pointer 拖动；不伪造浏览器 DataTransfer。 */
export interface InternalDropContext extends DropContextBase {
  kind: 'internal'
  payload: unknown
  source: HTMLElement
  dataTransfer: undefined
  event: PointerEvent
}

/** 来自浏览器窗口外部的原生拖放；不存在 UIKit payload 或来源元素。 */
export interface ExternalDropContext extends DropContextBase {
  kind: 'external'
  payload: undefined
  source: undefined
  dataTransfer: DataTransfer
  event: DragEvent
}

export type DropContext = InternalDropContext | ExternalDropContext

/**
 * 收集页面内拖动的来源和载荷。
 * @param drag - 本次拖动记录
 * @param event - 检查接收条件或放下时的指针事件
 * @param target - 接收元素
 * @returns 内部放置事件的上下文
 * @example
 * createInternalDropContext(drag, event, target) // 可读取拖动时携带的数据
 */
export function createInternalDropContext(
  drag: InternalDrag,
  event: PointerEvent,
  target: HTMLElement,
): InternalDropContext {
  return {
    kind: 'internal',
    payload: drag.payload,
    files: [],
    items: [],
    types: [],
    source: drag.source,
    target,
    dataTransfer: undefined,
    event,
  }
}

/**
 * 从原生拖放事件读取外部数据。
 * @param event - 浏览器拖放事件
 * @param target - 接收元素
 * @returns 外部放置上下文，缺少传输数据时为 undefined
 * @example
 * createExternalDropContext(event, target) // 可取得拖入的文件
 */
export function createExternalDropContext(
  event: DragEvent,
  target: HTMLElement,
): ExternalDropContext | undefined {
  const dataTransfer = event.dataTransfer
  if (!dataTransfer) return undefined

  return {
    kind: 'external',
    payload: undefined,
    files: Array.from(dataTransfer.files),
    items: Array.from(dataTransfer.items),
    types: Array.from(dataTransfer.types),
    source: undefined,
    target,
    dataTransfer,
    event,
  }
}

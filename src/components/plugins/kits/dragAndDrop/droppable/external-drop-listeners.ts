/**
 * Droppable 的系统外部材料入口。
 *
 * 原生 Drag and Drop 只负责接收浏览器外部的 DataTransfer；这里把它归一为
 * DropContext，并与页面内拖动共享接收判断和悬停状态。
 */
import type { EventListeners } from '../../../../Piv/on/event-declarations'
import { createExternalDropContext, type DropContext } from './dropContext'

export interface ExternalDropOptions {
  dropEffect: DataTransfer['dropEffect'] | undefined
  /**
   * 判断节点能否参与拖放。
   * @returns 已启用时为真
   */
  enabled(): boolean
  /**
   * 判断是否允许放入。
   * @param context - 拖入的数据和目标信息
   * @returns 允许放入时为真
   */
  accepts(context: DropContext): boolean
  /**
   * 接收通过检查的拖放内容。
   * @param context - 本次放入的数据和目标信息
   */
  onDrop(context: DropContext): void
  /**
   * 显示悬停反馈。
   * @param acceptable - 当前是否可放入
   */
  showHover(acceptable: boolean): void
  /**
   * 清除悬停状态。
   */
  resetHover(): void
}

/**
 * 监听浏览器原生拖放，维护外部拖入的悬停状态。
 * @param options - 启用条件、接收规则和放下回调
 * @returns 绑定到接收区的事件声明
 * @example
 * createExternalDropListeners(options) // 拖入接收区后更新悬停状态
 */
export function createExternalDropListeners(
  options: ExternalDropOptions,
): EventListeners {
  // 原生 dragenter/dragleave 会在子元素间移动时反复触发；计数归零才真正离开目标。
  let enteredChildren = 0

  return {
    // 记录拖入层级，避免跨子节点时反复离开
    dragenter: ({ event, element }) => {
      if (!options.enabled()) return
      enteredChildren += 1
      const context = createExternalDropContext(event, element)
      options.showHover(context ? options.accepts(context) : false)
    },
    dragover: {
      passive: false,
      // 检查外部拖入内容能否在此放下
      callback: ({ event, element, preventDefault }) => {
        const context = createExternalDropContext(event, element)
        if (!context || !options.accepts(context)) {
          options.showHover(false)
          return
        }

        options.showHover(true)
        preventDefault()
        if (options.dropEffect)
          context.dataTransfer.dropEffect = options.dropEffect
      },
    },
    // 离开最后一个子节点时清除悬停
    dragleave: () => {
      enteredChildren = Math.max(0, enteredChildren - 1)
      if (enteredChildren === 0) options.resetHover()
    },
    drop: {
      passive: false,
      // 处理外部放下的内容并结束悬停
      callback: ({ event, element, preventDefault }) => {
        const context = createExternalDropContext(event, element)
        const accepted = context ? options.accepts(context) : false
        enteredChildren = 0
        options.resetHover()
        if (!context || !accepted) return

        preventDefault()
        event.stopPropagation()
        options.onDrop(context)
      },
    },
  }
}

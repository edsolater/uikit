/**
 * 识别当前节点上的指针拖动手势。
 *
 * 移动达到阈值后才捕获指针，回调交付手势过程与位移。
 *
 * 调用方可以消费拖动，而无需移动节点或接入页面拖放。
 */
import { createInactivePlugin } from '../../tools/createInactivePlugin'

/** 当前拖动节点、原生指针事件和相对初始按下位置的位移。 */
export interface DragGestureSample {
  element: HTMLElement
  event: PointerEvent
  /** 从按下位置起累计的横向位移，单位为 CSS 像素，向右为正。 */
  deltaX: number
  /** 从按下位置起累计的纵向位移，单位为 CSS 像素，向下为正。 */
  deltaY: number
}

/** 选择哪个按下动作可以进入候选，并接收激活后的手势。 */
export interface DragGestureOptions {
  /** 横向或纵向移动达到这个距离就开始拖动，默认 4 个 CSS 像素。 */
  activationDistance?: number
  /**
   * 按下主指针时，判断要不要跟踪后续移动。
   * @param event - 按下时的指针事件
   * @param element - 候选节点
   * @returns 允许开始拖动时为真
   */
  canStart?: (event: PointerEvent, element: HTMLElement) => boolean
  /**
   * 通知拖动开始。
   * @param sample - 激活时的指针位置和节点
   */
  onStart?: (sample: DragGestureSample) => void
  /**
   * 第一次移动包含按下后累计到激活点的位移。
   * @param sample - 本次位置和位移
   */
  onMove?: (sample: DragGestureSample) => void
  /**
   * 通知拖动结束。
   * @param sample - 释放时的位置和节点
   */
  onEnd?: (sample: DragGestureSample) => void
  /**
   * 只有已经激活的拖动才收到取消通知。
   * @param element - 取消拖动的节点
   */
  onCancel?: (element: HTMLElement) => void
}

/** 结束绑定节点当前的候选或拖动。 */
export interface DragGestureController {
  /**
   * 取消当前拖动。
   */
  cancel(): void
}

/** 本次指针会话，监听器只在候选或已激活时存活。 */
interface PointerGesture {
  element: HTMLElement
  start: PointerEvent
  listeners: AbortController
  active: boolean
}

/**
 * 主指针移动达到阈值时开始报告拖动，短按和原生指针动作继续由节点处理。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: dragGesture_ } = configPlugin(dragGesture, { onMove: ({ deltaX }) => preview(deltaX) })
 * const view = <Piv use={dragGesture_}>感知拖动</Piv>
 */
export const dragGesture = createInactivePlugin<DragGestureOptions, DragGestureController>({
  name: 'drag-gesture',
  // 跟踪单个指针，达到阈值就报告手势
  pluginCore({ pluginOptions, addProps }) {
    /** 当前节点正在跟踪的唯一指针。 */
    let gesture: PointerGesture | undefined

    /**
     * 结束监听和捕获，只有实际开始过的手势才通知宿主。
     * @param event - 结束本次手势的事件
     * @example
     * finish(event) // 释放指针捕获并结束手势
     */
    function finish(event?: PointerEvent) {
      const current = gesture
      if (!current) return
      gesture = undefined
      current.listeners.abort()
      if (!current.active) return
      if (current.element.hasPointerCapture(current.start.pointerId)) {
        current.element.releasePointerCapture(current.start.pointerId)
      }
      if (event) pluginOptions.onEnd?.(sample(current, event))
      else pluginOptions.onCancel?.(current.element)
    }

    /**
     * 交付当前指针相对于原始落点的位移。
     * @param current - 当前手势
     * @param event - 最新指针事件
     * @returns 指针事件及相对起点的位移
     */
    function sample(current: PointerGesture, event: PointerEvent): DragGestureSample {
      return {
        element: current.element,
        event,
        deltaX: event.clientX - current.start.clientX,
        deltaY: event.clientY - current.start.clientY,
      }
    }

    /**
     * 只登记候选。过阈值前保留点击、焦点和原生控制的默认行为。
     * @param event - 指针按下事件
     * @param element - 响应手势的元素
     * @example
     * start(event, element) // 未达到阈值时仍可点击
     */
    function start(event: PointerEvent, element: HTMLElement) {
      if (gesture || !event.isPrimary || event.button !== 0 || pluginOptions.canStart?.(event, element) === false) return

      const listeners = new AbortController()
      const current = { element, start: event, listeners, active: false }
      gesture = current
      const owner = element.ownerDocument
      const options = { capture: true, signal: listeners.signal }

      // 确认当前指针已被捕获
      owner.addEventListener('gotpointercapture', capture => {
        if (capture.pointerId !== event.pointerId || current.active) return
        // 原生控件内部也能捕获指针；事件虽会重定向到宿主，但宿主本身不持有捕获。
        if (!element.hasPointerCapture(event.pointerId)) finish()
      }, options)
      // 只跟踪本次按下的指针
      owner.addEventListener('pointermove', move => {
        if (move.pointerId !== event.pointerId) return
        const next = sample(current, move)
        if (!current.active) {
          const distance = Math.max(Math.abs(next.deltaX), Math.abs(next.deltaY))
          if (distance < (pluginOptions.activationDistance ?? 4)) return
          current.active = true
          element.setPointerCapture(event.pointerId)
          move.preventDefault()
          pluginOptions.onStart?.(next)
        } else {
          move.preventDefault()
        }
        if (gesture === current) pluginOptions.onMove?.(next)
      }, { ...options, passive: false })
      owner.addEventListener('pointerup', release => {
        if (release.pointerId === event.pointerId) finish(release)
      }, options)
      owner.addEventListener('pointercancel', cancel => {
        if (cancel.pointerId === event.pointerId) finish()
      }, options)
      owner.addEventListener('lostpointercapture', lost => {
        if (lost.pointerId === event.pointerId) finish()
      }, options)
    }

    const cancel = () => finish()
    addProps({
      domRef: () => cancel,
      on: { pointerdown: ({ event, element }) => start(event, element) },
    })
    return { cancel }
  },
})

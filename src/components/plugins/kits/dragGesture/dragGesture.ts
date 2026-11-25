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
  /** 任一轴移动至少这么多 CSS 像素才开始。 */
  activationDistance?: number
  /** 在原生按下前判断当前节点是否接受候选。 */
  canStart?: (event: PointerEvent, element: HTMLElement) => boolean
  onStart?: (sample: DragGestureSample) => void
  /** 第一次移动包含按下后累计到激活点的位移。 */
  onMove?: (sample: DragGestureSample) => void
  onEnd?: (sample: DragGestureSample) => void
  /** 只有已经激活的拖动才收到取消通知。 */
  onCancel?: (element: HTMLElement) => void
}

/** 结束绑定节点当前的候选或拖动。 */
export interface DragGestureController {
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
 * 将超过阈值的主指针手势交给调用方，短按和原生指针动作继续由节点处理。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: letDragGesture } = dragGesture({ onMove: ({ deltaX }) => preview(deltaX) })
 * <Piv is={letDragGesture}>感知拖动</Piv>
 */
export const dragGesture = createInactivePlugin<DragGestureOptions, DragGestureController>({
  name: 'dragGesture',
  pluginCore({ pluginOptions, addProps }) {
    /** 当前节点正在跟踪的唯一指针。 */
    let gesture: PointerGesture | undefined

    /**
     * 结束监听和捕获，只有实际开始过的手势才通知宿主。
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
     */
    function start(event: PointerEvent, element: HTMLElement) {
      if (gesture || !event.isPrimary || event.button !== 0 || pluginOptions.canStart?.(event, element) === false) return

      const listeners = new AbortController()
      const current = { element, start: event, listeners, active: false }
      gesture = current
      const owner = element.ownerDocument
      const options = { capture: true, signal: listeners.signal }

      owner.addEventListener('gotpointercapture', capture => {
        if (capture.pointerId !== event.pointerId || current.active) return
        // 原生控件内部也能捕获指针；事件虽会重定向到宿主，但宿主本身不持有捕获。
        if (!element.hasPointerCapture(event.pointerId)) finish()
      }, options)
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

    /**
     * 取消尚未完成的指针会话。
     */
    const cancel = () => finish()
    addProps({
      domRef: () => cancel,
      on: { pointerdown: ({ event, element }) => start(event, element as HTMLElement) },
    })
    return { cancel }
  },
})

/** 确认原生显隐后，跟随 Popover 默认淡入或退层的实际完成信号。 */
import type { PopoverBodyOptions } from './popover'

export interface PopoverTransition {
  readonly direction: 'open' | 'close'
  /**
   * 监听本次过渡完成，仅在过程存活期间登记。
   * @param listener - 过渡完成时执行的动作
   */
  onEnd(listener: PopoverTransitionListener): void
  /**
   * 监听本次过渡取消，仅在过程存活期间登记。
   * @param listener - 过渡取消时执行的动作
   */
  onCancel(listener: PopoverTransitionListener): void
}

export interface PopoverTransitionContext {
  readonly transaction: PopoverTransition
}

/**
 * 响应浮层过渡。
 * @param context - 本次过渡的状态和控制方法
 */
export type PopoverTransitionListener = (
  context: PopoverTransitionContext,
) => void

/**
 * 打开跟随淡入，关闭优先等到浏览器释放顶层；没有过渡时即时完成。
 * @param element - 浮层正文
 * @param open - 是否正在打开
 * @returns 要等待的过渡，无过渡时无结果
 * @example
 * findPopoverTransition(element, open) // 打开时查找淡入过渡
 */
function findPopoverTransition(element: HTMLElement, open: boolean) {
  const transitions = element
    .getAnimations()
    .filter(
      (animation): animation is CSSTransition =>
        animation instanceof CSSTransition,
    )
  return (
    (!open
      ? transitions.find(
          animation => animation.transitionProperty === 'overlay',
        )
      : undefined) ??
    transitions.find(animation => animation.transitionProperty === 'opacity')
  )
}

/**
 * 当前段独立持有完成与取消订阅，反向淡入淡出由浏览器接续。
 * @param element - 正文元素
 * @param open - 本次是否打开
 * @param options - 过渡回调
 * @param release - 完成时释放本次记录
 * @returns 本次过渡的控制入口
 * @example
 * createTransition(element, open, options, release) // 只跟踪这一段过渡
 */
function createTransition(
  element: HTMLElement,
  open: boolean,
  options: PopoverBodyOptions,
  release: () => void,
) {
  let settled = false
  const listeners: Record<'end' | 'cancel', PopoverTransitionListener[]> = {
    end: [],
    cancel: [],
  }
  const context: PopoverTransitionContext = {
    transaction: {
      direction: open ? 'open' : 'close',
      onEnd(listener) {
        if (!settled) listeners.end.push(listener)
      },
      onCancel(listener) {
        if (!settled) listeners.cancel.push(listener)
      },
    },
  }

  /**
   * 把本次过渡信息传给监听者。
   * @param listener - 当前阶段的回调
   */
  function notify(listener?: PopoverTransitionListener) {
    try {
      listener?.(context)
    } catch (error) {
      globalThis.reportError(error)
    }
  }

  /**
   * 结束本段过渡，只通知一次完成或取消。
   * @param reason - 正常结束或中途取消
   * @example
   * finish('cancel') // 通知取消并释放监听
   */
  function finish(reason: 'cancel' | 'end') {
    if (settled) return
    settled = true
    release()
    const subscribers = listeners[reason]
    listeners.end = []
    listeners.cancel = []
    notify(
      reason === 'cancel'
        ? options.onCancel
        : open
          ? options.onOpenEnd
          : options.onCloseEnd,
    )
    for (const listener of subscribers) notify(listener)
  }

  function complete() {
    finish(element.matches(':popover-open') === open ? 'end' : 'cancel')
  }

  /**
   * 正文先隐藏时，浏览器会取消尚未结束的过渡。已隐藏且退层的正文应交付关闭完成。
   * @example
   * onAnimationCancel() // 检查正文是否已经隐藏并退出顶层
   */
  function onAnimationCancel() {
    if (settled) return
    if (open || !element.isConnected || element.matches(':popover-open')) {
      finish('cancel')
      return
    }
    /** 关闭已生效，但离散过渡可能仍把正文留在顶层继续淡出。 */
    const style = getComputedStyle(element)
    finish(
      style.display === 'none' && style.getPropertyValue('overlay') === 'none'
        ? 'end'
        : 'cancel',
    )
  }

  return {
    cancel: () => finish('cancel'),
    /** 开始监听过渡，没有动画时立即结束。 */
    start() {
      const transition = findPopoverTransition(element, open)
      transition?.finished.then(complete, onAnimationCancel)
      notify(open ? options.onOpenStart : options.onCloseStart)
      if (!transition) complete()
    },
  }
}

/**
 * 在下一次 beforetoggle 或本次 toggle 时，检查上次开关请求是否已生效。
 * @param options - 打开、关闭和取消时的回调
 * @returns 请求、确认和清理过渡的方法
 * @example
 * createPopoverTransitions(options) // 按真实开关状态确认请求
 */
export function createPopoverTransitions(options: PopoverBodyOptions) {
  let pendingOpen: boolean | undefined
  let current: ReturnType<typeof createTransition> | undefined
  let disposed = false
  return {
    /**
     * 记录浮层下一次开关请求。
     * @param open - 期望的打开状态
     * @example
     * transition.requestToggle(true) // 过渡中记下打开请求
     */
    requestToggle(open: boolean) {
      if (
        current ||
        options.onOpenStart ||
        options.onOpenEnd ||
        options.onCloseStart ||
        options.onCloseEnd ||
        options.onCancel
      ) {
        pendingOpen = open
      }
    },
    /**
     * 核对原生浮层状态后启动对应过渡。
     * @param element - 触发切换的正文元素
     * @example
     * confirmToggle(element) // 确认请求是否已生效
     */
    confirmToggle(element: HTMLElement) {
      const open = pendingOpen
      pendingOpen = undefined
      if (open === undefined || element.matches(':popover-open') !== open)
        return
      current?.cancel()
      if (
        disposed ||
        pendingOpen !== undefined ||
        element.matches(':popover-open') !== open
      )
        return
      current = createTransition(element, open, options, () => {
        current = undefined
      })
      current.start()
    },
    /** 清除待确认的请求和正在监听的过渡。 */
    dispose() {
      disposed = true
      pendingOpen = undefined
      current?.cancel()
    },
  }
}

/**
 * 浏览器帧调度 hook。
 *
 * 负责延迟若干帧执行动作、覆盖未完成的调度，并在所属作用域释放时取消调度。
 *
 * 让调用方不必各自维护帧句柄与清理动作。
 */
import { onCleanup } from '@/foundation'

/**
 * 在约定的动画帧执行任务。
 */
type AnimationFrameCallback = () => void

type UseBrowserAnimationFrameReturn = {
  /**
   * 安排一个回调在若干帧之后执行。
   * 新请求会取消当前尚未完成的那次调度，避免重复堆积。
   * @param callback - 到期后执行的任务
   * @param waitFrames - 要等的帧数
   */
  request: (callback: AnimationFrameCallback, waitFrames?: number) => void

  /** 取消当前还没执行到的帧调度。 */
  cancel: () => void
}

/**
 * 安排回调在指定帧执行。新请求替换尚未执行的回调，作用域释放时自动取消。
 * @returns 安排任务和取消任务的方法
 * @example
 * useBrowserAnimationFrame().request(draw, 2) // 等两帧再绘制
 */
export function useBrowserAnimationFrame(): UseBrowserAnimationFrameReturn {
  let currentFrameId: number | null = null

  /** 取消排队中的动画帧回调。 */
  const cancel = () => {
    if (currentFrameId === null) {
      return
    }

    window.cancelAnimationFrame(currentFrameId)
    currentFrameId = null
  }

  /**
   * 等指定帧数后执行回调，新请求会替换旧请求。
   * @param callback - 到时执行的操作
   * @param waitFrames - 等待帧数（至少一帧）
   * @example
   * request(draw, 2) // 第二帧绘制
   */
  const request = (callback: AnimationFrameCallback, waitFrames = 1) => {
    cancel()

    /**
     * 逐帧倒数，到时执行回调。
     * @param remainingFrames - 还需等待的帧数
     * @example
     * schedule(2) // 等两帧再执行回调
     */
    const schedule = (remainingFrames: number) => {
      currentFrameId = window.requestAnimationFrame(
      // 等到指定帧再执行回调
      () => {
        if (remainingFrames <= 1) {
          currentFrameId = null
          callback()
          return
        }

        schedule(remainingFrames - 1)
      })
    }

    schedule(Math.max(1, waitFrames))
  }

  onCleanup(cancel)

  return {
    request,
    cancel,
  }
}

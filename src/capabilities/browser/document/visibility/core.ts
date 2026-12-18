/**
 * 当前页面的可见状态。
 *
 * 组件内外都能读取和订阅，调用方各自取消监听。
 *
 * 页面隐藏后是否暂停请求或断开连接，由调用方决定。
 */
export const documentVisibility = {
  /**
   * 读取当前页面的可见状态。
   * @returns 浏览器报告的 visibilityState
   */
  read(): DocumentVisibilityState {
    return document.visibilityState
  },

  /**
   * 页面可见状态变化时通知监听者。
   * @param listener - 收到变化后的可见状态
   * @returns 停止监听的函数
   * @example
   * const stop = documentVisibility.subscribe(console.log) // 可见状态变化时输出新状态
   */
  subscribe(listener: (visibility: DocumentVisibilityState) => void): () => void {
    /** 上一次读到的可见状态。 */
    let previous = document.visibilityState
    /**
     * 只有可见状态变了才通知，忽略重复事件。
     */
    const update = () => {
      const current = document.visibilityState
      if (current === previous) return
      previous = current
      listener(current)
    }
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  },
}

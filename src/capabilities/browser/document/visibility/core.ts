/**
 * 当前文档的原生可见性事实。
 *
 * 组件与非组件消费者共用读值和订阅；监听由各调用方释放。
 *
 * 不保存业务活跃状态，也不决定请求和连接的生命周期。
 */
export const documentVisibility = {
  /**
   * 读取此刻的 Page Visibility 状态。
   */
  read(): DocumentVisibilityState {
    return document.visibilityState
  },

  /**
   * 通知实际发生的可见状态变化，返回该监听的释放动作。
   */
  subscribe(listener: (visibility: DocumentVisibilityState) => void): () => void {
    /** 本监听最后交付的原生状态。 */
    let previous = document.visibilityState
    /**
     * 只交付状态边沿，重复浏览器事件不会重复唤醒消费者。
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

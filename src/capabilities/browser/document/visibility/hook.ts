/**
 * 将 Page Visibility API 的当前文档可见状态作为 State 暴露。
 * 监听属于调用组件，卸载即释放；不判断窗口焦点，也不决定业务是否刷新。
 */
import { createState, onMount, type State } from '@/foundation'

/**
 * 返回浏览器当前文档的可见状态，并随 visibilitychange 更新。
 */
export function useDocumentVisibility(): State<DocumentVisibilityState> {
  /** 当前原生可见状态，不包含焦点或业务刷新策略。 */
  const visibility = createState(document.visibilityState)
  onMount(() => {
    /**
     * 同步挂载时及每次事件后的浏览器事实。
     */
    const update = () => visibility.set(document.visibilityState)
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  })
  return visibility
}

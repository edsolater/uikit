/**
 * 将 Page Visibility API 的当前文档可见状态作为 State 暴露。
 * 监听属于调用组件，卸载即释放；不判断窗口焦点，也不决定业务是否刷新。
 */
import { createState, onMount, type State } from '@/foundation'
import { documentVisibility } from './core'

/**
 * 返回浏览器当前文档的可见状态，并随 visibilitychange 更新。
 * @returns 当前可见状态，切换标签页时更新
 */
export function useDocumentVisibility(): State<DocumentVisibilityState> {
  /** 当前原生可见状态，不包含焦点或业务刷新策略。 */
  const visibility = createState(documentVisibility.read())
  // 先读取当前可见性，再订阅变化
  onMount(() => {
    visibility.set(documentVisibility.read())
    return documentVisibility.subscribe(visibility.set)
  })
  return visibility
}

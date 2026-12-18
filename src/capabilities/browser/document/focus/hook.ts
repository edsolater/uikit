/**
 * 将 document.hasFocus() 作为 State 暴露，跟随窗口 focus/blur。
 * 监听属于调用组件，卸载即释放；焦点与文档可见状态保持独立。
 */
import { createState, onMount, type State } from '@/foundation'

/**
 * 返回当前文档是否拥有焦点，不把失焦解释为页面隐藏。
 * @returns 文档焦点状态（失焦不代表隐藏）
 * @example
 * const focused = useDocumentFocus() // 切换窗口时跟着更新
 */
export function useDocumentFocus(): State<boolean> {
  /** 文档是否有焦点，和页面是否可见分开记录。 */
  const focused = createState(document.hasFocus())
  // 挂载后跟踪文档焦点
  onMount(() => {
    /**
     * 窗口获得或失去焦点时，重新检查文档是否有焦点。
     * @returns 更新后的焦点 State
     */
    const update = () => focused.set(document.hasFocus())
    update()
    window.addEventListener('focus', update)
    window.addEventListener('blur', update)
    return () => {
      window.removeEventListener('focus', update)
      window.removeEventListener('blur', update)
    }
  })
  return focused
}

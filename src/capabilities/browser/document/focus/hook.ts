/**
 * 将 document.hasFocus() 作为 State 暴露，跟随窗口 focus/blur。
 * 监听属于调用组件，卸载即释放；焦点与文档可见状态保持独立。
 */
import { createState, onMount, type State } from '@/foundation'

/**
 * 返回当前文档是否拥有焦点，不把失焦解释为页面隐藏。
 */
export function useDocumentFocus(): State<boolean> {
  /** 文档焦点事实，与可见状态独立。 */
  const focused = createState(document.hasFocus())
  onMount(() => {
    /**
     * 每次窗口焦点变化后重新读取原生焦点事实。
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

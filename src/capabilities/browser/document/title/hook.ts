/**
 * 浏览器标签页标题。
 *
 * 把传入的标题写到 document.title，其他地方改标题时也更新 State。
 *
 * 页面可以直接读取标签页当前显示的标题，无需另存一份。
 */
import { isString } from '@edsolater/fnkit'
import {
  createEffect,
  onCleanup,
  createState,
  val,
  type Source,
  type State,
} from '@/foundation'

/**
 * 读取浏览器当前标题；服务端使用输入来源的当前值，没有标题时返回空字符串。
 * @param nextTitle - 服务端读取的标题来源
 * @returns 当前标题，缺省为空字符串
 */
function readBrowserDocumentTitle(nextTitle: Source<string | undefined>) {
  // 服务端没有 document，直接读传入的标题
  return typeof document === 'undefined'
    ? (val(nextTitle) ?? '')
    : document.title
}

/**
 * 跟随标题来源同步 document.title，并返回可读取的浏览器标题状态。
 * 空标题不覆盖浏览器标题；所属作用域释放时停止观察浏览器标题变化。
 * @param nextTitle - 要同步到标签页的标题
 * @returns 跟随浏览器标题更新的状态
 * @example
 * useDocumentTitle('订单') // 将标签页标题改为“订单”
 */
export function useDocumentTitle(
  nextTitle?: Source<string | undefined>,
): State<string> {
  // 以浏览器实际显示的标题为准
  const currentTitle = createState(readBrowserDocumentTitle(nextTitle))

  if (typeof document !== 'undefined') {
    const observer = new MutationObserver(() => {
      currentTitle.set(document.title)
    })

    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    })

    onCleanup(() => observer.disconnect())
  }

  // 标题变化时同步浏览器标签页
  createEffect(nextTitle, title => {
    if (
      typeof document === 'undefined' ||
      !isString(title) ||
      title.length === 0
    ) {
      return
    }

    if (document.title !== title) {
      document.title = title
    }

    currentTitle.set(document.title)
  })

  return currentTitle
}

import { isArray, type AbortSignal } from '@edsolater/fnkit'

/**
 * 等元素接入文档后返回同一元素。
 *
 * @param dom - 等待接入文档的元素或异步来源
 * @param signal - 一个或多个取消信号，任意一个触发就停止等待，以原原因拒绝并解除观察
 * @param observeRoot - 默认观察元素所属文档及当前影子树。要插入其他文档或影子树时，传入目标根
 * @returns 挂载后得到原元素
 * @example
 * const element = await whenAttachedInDocument(domProxy, signal, shadowRoot)
 */
export async function whenAttachedInDocument<T extends Element>(
  dom: T | PromiseLike<T>,
  signal?: AbortSignal | AbortSignal[],
  observeRoot?: Document | ShadowRoot,
): Promise<T> {
  const signals = isArray(signal) ? signal : signal ? [signal] : []
  for (const item of signals) item.throwIfAborted()
  const { promise, resolve, reject } = Promise.withResolvers<T>()
  let observer: MutationObserver | undefined
  const subscriptions = signals.map(item => item.onAbort(() => reject(item.reason)))
  try {
    Promise.resolve(dom).then(
    // 取消后停止等待，已连接时直接交付节点
    element => {
      if (signals.some(item => item.aborted)) return
      if (element.isConnected) return resolve(element)
      observer = new MutationObserver(() => {
        if (element.isConnected) resolve(element)
      })
      const options = { childList: true, subtree: true }
      const documentRoot = observeRoot?.ownerDocument ?? observeRoot ?? element.ownerDocument
      observer.observe(documentRoot, options)
      // 影子树内的插入和宿主接入文档分别发生在两个观察边界。
      let root: Node = observeRoot ?? element.getRootNode()
      while (root.nodeType === Node.DOCUMENT_FRAGMENT_NODE && 'host' in root) {
        observer.observe(root, options)
        root = (root as ShadowRoot).host.getRootNode()
      }
    }).catch(reject)
    return await promise
  } finally {
    observer?.disconnect()
    for (const subscription of subscriptions) subscription.unsubscribe()
  }
}

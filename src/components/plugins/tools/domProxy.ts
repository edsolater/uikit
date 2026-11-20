import {
  AbortController,
  toPromiseResultProxy,
  type AbortSignal,
  type PromiseResultProxy,
} from '@edsolater/fnkit'
import { onCleanup } from '@/foundation'
import { isDisposed, runWithOwner, type getOwner } from '@/foundation/reactivity'
import { whenAttachedInDocument } from '../../tools/whenAttachedInDocument'

export type DomProxy<T extends HTMLElement> = PromiseResultProxy<T> & {
  /** 等待元素接入文档；插件作用域退出时返回 false，调用方取消时以原原因拒绝。 */
  isReady(observeRoot?: Document | ShadowRoot, signal?: AbortSignal): Promise<boolean>
  /** 同步检查已取得的节点仍在文档中，且代理的所属作用域仍存活。 */
  isAttached(el: T): boolean
}

/** 为首次 DOM 引用提供就绪查询，保留原代理的属性、方法与 Promise 协议。 */
export function createDomProxy<T extends HTMLElement>(
  first: Promise<T>,
  owner: ReturnType<typeof getOwner>,
): DomProxy<T> {
  let signal: AbortSignal | undefined
  if (owner) {
    const lifetime = new AbortController()
    signal = lifetime.signal
    if (isDisposed(owner)) lifetime.abort()
    else runWithOwner(owner, () => onCleanup(() => lifetime.abort()))
  }
  const proxy = toPromiseResultProxy(first)
  async function isReady(observeRoot?: Document | ShadowRoot, caller?: AbortSignal) {
    try {
      const signals = signal && caller ? [signal, caller] : signal ?? caller
      await whenAttachedInDocument(first, signals, observeRoot)
      caller?.throwIfAborted()
      return !signal?.aborted
    } catch (error) {
      if (signal?.aborted && error === signal.reason) return false
      throw error
    }
  }

  /**
   * 在业务操作开始前检查节点与代理是否仍可用。
   */
  function isAttached(el: T): boolean {
    return !signal?.aborted && el.isConnected
  }

  return new Proxy(proxy, {
    get(target, key) {
      if (key === 'isReady') return isReady
      if (key === 'isAttached') return isAttached
      return Reflect.get(target, key)
    },
    has(target, key) {
      return key === 'isReady' || key === 'isAttached' || Reflect.has(target, key)
    },
  }) as DomProxy<T>
}

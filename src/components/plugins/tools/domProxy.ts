/**
 * 插件持有的 DOM 引用与就绪查询。
 *
 * 引用交付首个元素，插件可等待它接入文档，也可同步检查已取得的节点。
 *
 * 节点仍可能连在页面上，而创建代理的插件已退出。就绪查询也要反映插件能否继续使用这个节点。
 */
import {
  AbortController,
  toPromiseResultProxy,
  type AbortSignal,
  type PromiseResultProxy,
} from '@edsolater/fnkit'
import { onCleanup } from '@/foundation'
import { isDisposed, runWithOwner, type getOwner } from '@/foundation'
import { whenAttachedInDocument } from '../../tools/whenAttachedInDocument'

/** 首个元素的异步引用，带有按所属作用域判断就绪与连接状态的查询。 */
export type DomProxy<T extends HTMLElement> = PromiseResultProxy<T> & {
  /**
   * 等待节点接入文档；传入的 Document 或 ShadowRoot 用于观察节点插入。作用域退出返回 false，调用方取消等待则以原原因拒绝。
   * @param observeRoot - 监听插入操作的文档或影子根
   * @param signal - 用于取消等待
   * @returns 接入后为真，作用域退出时为假
   */
  isReady(observeRoot?: Document | ShadowRoot, signal?: AbortSignal): Promise<boolean>
  /**
   * 同步检查已取得的节点仍连接在页面中，且创建代理的那次计算仍有效。
   * @param el - 先前取得的节点
   * @returns 节点仍连接且本次计算仍有效时为真
   */
  isAttached(el: T): boolean
}

/**
 * 为首个 DOM 元素添加就绪查询。传入 owner 时，创建它的计算重跑或退出都会使本次查询能力失效。
 * 没有 owner 时，等待仍可由调用方取消。
 * @param first - 首个节点引用
 * @param owner - 管理清理的作用域
 * @returns 带挂载查询的元素代理
 * @example
 * createDomProxy(first, owner) // 可等待元素挂载
 */
export function createDomProxy<T extends HTMLElement>(
  first: Promise<T>,
  owner: ReturnType<typeof getOwner>,
): DomProxy<T> {
  /** 即使没有人等 DOM，所属计算重跑时也要让旧代理立即失效。 */
  let expired = owner ? isDisposed(owner) : false
  /** 仅为实际调用 isReady 的等待创建取消信号，普通 DOM 引用退出时只需标记失效。 */
  let lifetime: AbortController | undefined
  if (owner && !expired)
    // 把代理的有效期绑定到创建它的作用域
    runWithOwner(owner, () => onCleanup(
    // 让代理失效并取消未完成的等待
    () => {
      expired = true
      lifetime?.abort()
    }))
  /** 保留首个元素的属性、方法和 Promise 读取协议。 */
  const proxy = toPromiseResultProxy(first)
  /**
   * 等到引用实际接入文档。即使在清理后才首次调用，也要立即告知插件已经失效。
   * @param observeRoot - 检查挂载位置的根
   * @param caller - 调用方的取消信号
   * @returns 挂载后为 true，作用域已结束时为 false，调用方取消时抛出原原因
   * @example
   * await isReady() // 挂载后得到 true，作用域已结束则得到 false
   */
  async function isReady(observeRoot?: Document | ShadowRoot, caller?: AbortSignal) {
    if (expired) return false
    /** 该作用域内的所有等待共同随本次计算退出。 */
    const signal = owner ? (lifetime ??= new AbortController()).signal : undefined
    try {
      /** 作用域退出或本次调用被取消，任一来源都能结束等待。 */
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
   * 检查代理还能不能操作这个节点。
   * @param el - 代理指向的元素
   * @returns 代理未过期且元素仍连接到文档时为 true
   */
  function isAttached(el: T): boolean {
    return !expired && el.isConnected
  }

  return new Proxy(proxy, {
    // 提供所属作用域的两项就绪查询，其余成员沿用原 DOM 引用的读取协议
    get(target, key) {
      if (key === 'isReady') return isReady
      if (key === 'isAttached') return isAttached
      return Reflect.get(target, key)
    },
    // 让 in 运算符也能找到 isReady 和 isAttached
    has(target, key) {
      return key === 'isReady' || key === 'isAttached' || key in target
    },
  }) as DomProxy<T>
}

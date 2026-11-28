/** 让 State 读取 PromiseLike 的完成值，等待和错误交给 Solid 处理。 */
import { hasProperty, isFunction, isObjectLike } from '@edsolater/fnkit'
import { createSignal, runWithOwner, untrack, type Accessor } from 'solid-js'

/**
 * 判断是否可按 PromiseLike 读取。
 */
export function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  // 原始值没有可跟踪的 then getter，无需为它创建回调并进入隔离读取作用域。
  if (!isObjectLike(value)) return false
  return untrack(() => hasProperty(value, 'then', isFunction))
}

/** 复用同一 PromiseLike 的读取结果，不受首个消费者卸载影响。 */
const promiseReads = new WeakMap<PromiseLike<unknown>, Accessor<unknown>>()

/**
 * 读取 PromiseLike 的完成值，复用已有结果；未就绪时等待，失败时抛出原始错误。
 */
export function readPromise(promise: PromiseLike<unknown>): unknown {
  /** 供本次消费复用的读端。 */
  let read = promiseReads.get(promise)

  if (!read) {
    read = runWithOwner(
      null,
      () => createSignal(() => Promise.resolve(promise))[0],
    )
    promiseReads.set(promise, read)
  }

  return read()
}

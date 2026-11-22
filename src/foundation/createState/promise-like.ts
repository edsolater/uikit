/** PromiseLike 识别与原生异步读取。等待、失败和完成状态由 Solid 管理。 */
import { hasProperty, isFunction } from '@edsolater/fnkit'
import { createSignal, runWithOwner, untrack, type Accessor } from 'solid-js'

/** 对象公开可调用的 then 时，按 PromiseLike 协议处理。 */
export function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return untrack(() => hasProperty(value, 'then', isFunction))
}

// 裸 Promise 没有自己的响应式读取端。按身份复用，避免重复读取重新进入等待。
// 读取端不归首个消费者所有，消费者卸载后其他读取仍能取得同一完成结果。
const promiseReads = new WeakMap<PromiseLike<unknown>, Accessor<unknown>>()

/**
 * 按来源身份复用原生异步读取，交付完成值并保留原生等待与错误。
 */
export function readPromise(promise: PromiseLike<unknown>): unknown {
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

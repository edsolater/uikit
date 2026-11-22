/** PromiseLike 识别与原生异步读取。等待、失败和完成状态由 Solid 管理。 */
import { hasProperty, isFunction } from '@edsolater/fnkit'
import { createSignal, runWithOwner, untrack, type Accessor } from 'solid-js'

/**
 * 判断输入是否公开可调用的 then，供异步读取选择 PromiseLike 协议。
 */
export function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return untrack(() => hasProperty(value, 'then', isFunction))
}

/** 每个 PromiseLike 对应的 Solid 读取端，独立于首个消费者的作用域。 */
const promiseReads = new WeakMap<PromiseLike<unknown>, Accessor<unknown>>()

/**
 * 按来源身份复用原生异步读取，交付完成值并保留原生等待与错误。
 */
export function readPromise(promise: PromiseLike<unknown>): unknown {
  /** 此 Promise 已有的共享读取端，首次消费时建立。 */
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

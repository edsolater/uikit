/** 让 State 读取 PromiseLike 的完成值，等待和错误交给 Solid 处理。 */
import { hasProperty, isFunction, isObjectLike } from '@edsolater/fnkit'
import { createSignal, runWithOwner, untrack, type Accessor } from 'solid-js'

/**
 * 判断能否按 PromiseLike 读取，不跟踪读取 then 时产生的依赖。
 * @param value - 待检查的值
 * @returns 对象或函数上有可调用的 then 时为 true
 */
export function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  // 原始值没有可跟踪的 then getter，无需为它创建回调并进入隔离读取作用域。
  if (!isObjectLike(value)) return false
  return untrack(() => hasProperty(value, 'then', isFunction))
}

/** 复用同一 PromiseLike 的读取结果，不受首个消费者卸载影响。 */
const promiseReads = new WeakMap<PromiseLike<unknown>, Accessor<unknown>>()

/**
 * 同步读取异步结果。同一个来源复用已有的读取函数。
 * @param promise - 提供要读取的异步结果
 * @returns 成功时的值。尚未就绪时抛出等待信号，失败时抛出原错误
 * @example
 * readPromise(request) // 请求成功后读到返回值
 */
export function readPromise(promise: PromiseLike<unknown>): unknown {
  /** 本次复用的读取函数。 */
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

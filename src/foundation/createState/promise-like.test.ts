/**
 * 本文件验证 PromiseLike 转换产生的 State 结算行为。
 * State 身份复用由 ../tools/state.test.ts 验证。
 */
import { expect, test } from 'vitest'
import { createMemo, createRoot, createSignal, flush, NotReadyError, resolve } from 'solid-js'
import { state } from './tools/state'
import { isPromiseLike } from './promise-like'

test('原始值直接排除，普通对象、继承属性和函数仍按 then 能力判断', () => {
  for (const value of [undefined, null, false, 0, '', 1n, Symbol('值')])
    expect(isPromiseLike(value)).toBe(false)
  expect(isPromiseLike({})).toBe(false)
  expect(isPromiseLike({ then: 1 })).toBe(false)
  expect(isPromiseLike(Object.create({ then() {} }))).toBe(true)
  expect(isPromiseLike(Object.assign(() => {}, { then() {} }))).toBe(true)
  expect(isPromiseLike(Promise.resolve(1))).toBe(true)
})

test('对象 then getter 仍隔离依赖，错误保持原样传播', () => {
  /** 只有 getter 主动读取的信号，不应成为能力判断的依赖。 */
  const [then, updateThen] = createSignal<unknown>(undefined)
  /** 记录判断所属计算有没有被意外重新触发。 */
  let checks = 0
  /** getter 不求值 Promise，只交付当前能力。 */
  const input = { get then() { return then() } }
  /** 为判断计算提供真实的生命周期。 */
  const { check, dispose } = createRoot(dispose => ({
    check: createMemo(() => { checks++; return isPromiseLike(input) }),
    dispose,
  }))
  try {
    expect(check()).toBe(false)
    updateThen(() => () => {})
    flush()
    expect(check()).toBe(false)
    expect(checks).toBe(1)
    expect(isPromiseLike(input)).toBe(true)
    /** getter 失败不是“没有 then”，不能吞掉。 */
    const failure = new Error('读取 then 失败')
    expect(() => isPromiseLike({ get then() { throw failure } })).toThrow(failure)
  } finally {
    dispose()
  }
})

interface Deferred<V> {
  promise: Promise<V>
  resolve(value: V): void
  reject(reason: unknown): void
}

/**
 * 创建由测试主动结算的 Promise。
 */
function createDeferred<V>(): Deferred<V> {
  let resolve!: (value: V) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<V>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

test('State 从原生 pending 进入 PromiseLike 完成值', async () => {
  const deferred = createDeferred<number>()
  const node = state(deferred.promise)

  expect(node._read).toThrow(NotReadyError)

  deferred.resolve(8)
  await resolve(node._read)

  expect(node._read()).toBe(8)
})

test('默认 PromiseLike 失败由原生计算传播，不伪装为 undefined', async () => {
  const deferred = createDeferred<number>()
  const view = state(deferred.promise)
  const error = new Error('读取失败')
  const settled = resolve(view._read)
  deferred.reject(error)
  await expect(settled).rejects.toBe(error)
  expect(view._read).toThrow('读取失败')
})

test('完成的 undefined 保持完成值', async () => {
  const request = Promise.withResolvers<undefined>()
  const view = state(request.promise)
  expect(view._read).toThrow(NotReadyError)
  request.resolve(undefined)
  await expect(resolve(view._read)).resolves.toBeUndefined()
  expect(view._read()).toBeUndefined()
})

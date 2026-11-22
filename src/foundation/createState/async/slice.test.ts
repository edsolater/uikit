/** State 的 Promise 接入沿用原生回调、等待与作用域行为。 */
import { createMemo, createRoot, createSignal as createNativeSignal, flush, NotReadyError } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createState } from '../state'
import { state } from '../tools/state'
import { val } from '../read'
import { slice } from './slice'

test('await 是一次实际读取，未消费的计算到等待时才执行并复用对象', async () => {
  let calls = 0
  const node = state(() => {
    calls++
    return { count: 2 }
  })
  expectTypeOf<Awaited<typeof node>>().toEqualTypeOf<{ count: number }>()
  expect(calls).toBe(0)
  const first = await node
  expectTypeOf(slice(node)).toEqualTypeOf<Promise<{ count: number }>>()
  expect(first).toEqual({ count: 2 })
  expect(calls).toBe(1)
  expect(await node).toBe(first)
  expect(await slice(node)).toBe(first)
  expect(val(node)).toBe(first)
  expect(calls).toBe(1)
})

test('then 回调异步交付，返回值和错误恢复沿用原生 Promise', async () => {
  const node = state(3)
  let synchronous = true
  const callback = vi.fn((value: number) => {
    expect(synchronous).toBe(false)
    return value * 2
  })
  const pending = node.then(callback)
  expect(callback).not.toHaveBeenCalled()
  synchronous = false
  expect(await pending).toBe(6)
  expect(await node.then()).toBe(3)
  const error = new Error('回调失败')
  await expect(node.then(() => { throw error })).rejects.toBe(error)
  expect(await Promise.reject(error).then(undefined, () => node)).toBe(3)
})

test('Promise.resolve 和 Promise.all 读取完成值，嵌套 State 不反复同化', async () => {
  const first = state(2)
  const nested = state(() => first)
  const second = state(Promise.resolve(5))
  expect(await Promise.resolve(nested)).toBe(2)
  expect(await Promise.all([first, second, nested])).toEqual([2, 5, 2])
  const handler = () => 7
  expect(await state(() => handler)).toBe(handler)
})

test('已完成的 Promise 保留本次结果，后续等待重新读取 State 的新值', async () => {
  const node = createState(2)
  const snapshot = Promise.resolve(node)
  expect(await snapshot).toBe(2)
  node.set(4)
  flush()
  expect(await snapshot).toBe(2)
  expect(await node).toBe(4)
})

test('pending 来源及 then 拒绝回调保留原始错误', async () => {
  const request = Promise.withResolvers<number>()
  const node = state(request.promise)
  const error = new Error('请求失败')
  const failed = Promise.resolve(node)
  const recovered = node.then(undefined, reason => {
    expect(reason).toBe(error)
    return 9
  })
  request.reject(error)
  await expect(failed).rejects.toBe(error)
  expect(await recovered).toBe(9)
  await expect(slice(node)).rejects.toBe(error)
})

test('片段等待原请求，后续写入留给当前 State 和之后的片段', async () => {
  const request = Promise.withResolvers<number>()
  const input = createState(1)
  const node = state(() => val(input) === 1 ? request.promise : 7)
  const waiting = slice(node)
  input.set(2)
  flush()
  expect(val(node)).toBe(7)
  request.resolve(99)
  expect(await waiting).toBe(99)
  await request.promise
  flush()
  expect(await node).toBe(7)
  input.set(1)
  flush()
  expect(await node).toBe(99)
})

test('短期消费者作用域释放不会中断已建立的等待', async () => {
  const request = Promise.withResolvers<number>()
  const node = state(request.promise)
  let pending!: PromiseLike<number>
  const dispose = createRoot(dispose => {
    pending = node.then(value => value)
    return dispose
  })
  dispose()
  request.resolve(8)
  expect(await pending).toBe(8)
  expect(await node).toBe(8)
})

test('对象内部的 Promise 保持原引用，不扩大为整份对象的等待条件', async () => {
  const request = Promise.withResolvers<number>()
  const original = { promise: request.promise }
  const node = state(original)
  expectTypeOf<Awaited<typeof node>>().toEqualTypeOf<{ promise: Promise<number> }>()
  let fieldSettled = false
  request.promise.then(() => { fieldSettled = true })
  const value = await node
  expect(value).toBe(original)
  expect(value.promise).toBe(request.promise)
  expect(fieldSettled).toBe(false)
  request.resolve(5)
  expect(await value.promise).toBe(5)
})

test('追踪计算中注册 then 使用独立读取，不订阅注册位置的上游', async () => {
  const source = createState(2)
  let registrations = 0
  let pending!: PromiseLike<number>
  const scope = createRoot(dispose => {
    const registered = createMemo(() => {
      registrations++
      pending = source.then(value => value * 2)
      return '已登记'
    })
    return { registered, dispose }
  })
  try {
    expect(scope.registered()).toBe('已登记')
    expect(await pending).toBe(4)
    expect(registrations).toBe(1)
    source.set(3)
    flush()
    expect(scope.registered()).toBe('已登记')
    expect(registrations).toBe(1)
    expect(await source).toBe(3)
  } finally {
    scope.dispose()
  }
})

test('pending 根节点片段固定原 Promise，后续写入留在当前节点', async () => {
  const request = Promise.withResolvers<number>()
  const node = createState(request.promise)
  const part = slice(node)
  node.set(7)
  flush()
  request.resolve(3)
  expect(await part).toBe(3)
  expect(val(node)).toBe(7)
})

test.each(['直接切片', '预读等待'] as const)('%s 后并行片段复用已访问的 pending 函数来源', async mode => {
  const request = Promise.withResolvers<number>()
  const input = createState(request.promise)
  const node = state(() => val(input))
  if (mode === '预读等待') expect(() => val(node)).toThrow(NotReadyError)
  const first = slice(node)
  const second = slice(node)
  input.set(7)
  flush()
  request.resolve(3)
  expect(await first).toBe(3)
  expect(await second).toBe(3)
  expect(val(node)).toBe(7)
})

test('显式 mapper 的并行片段固定原上游队列', async () => {
  const request = Promise.withResolvers<number>()
  const input = createState(request.promise)
  const mapper = vi.fn((value: number) => value * 2)
  const node = state(input, mapper)
  const first = slice(node)
  const second = slice(node)
  input.set(7)
  flush()
  request.resolve(3)
  expect(await first).toBe(6)
  expect(await second).toBe(6)
  expect(val(node)).toBe(14)
  expect(mapper).toHaveBeenCalledTimes(2)
})

test('同一请求成功后，片段与 val 共享对象且不再计算', async () => {
  const request = Promise.withResolvers<number>()
  const input = createState(request.promise)
  const compute = vi.fn(() => ({ value: val(input) }))
  const node = state(compute)
  const first = slice(node)
  const second = slice(node)
  request.resolve(3)
  const result = await first
  expect(await second).toBe(result)
  const completedCalls = compute.mock.calls.length
  expect(val(node)).toBe(result)
  expect(await slice(node)).toBe(result)
  expect(compute).toHaveBeenCalledTimes(completedCalls)
  input.set(7)
  flush()
  expect(val(node)).toEqual({ value: 7 })
  expect(val(node)).not.toBe(result)
})

test('相对更新步骤的片段在原请求完成后只成功计算一次', async () => {
  const request = Promise.withResolvers<number>()
  const node = createState(request.promise)
  const update = vi.fn((value: number) => value + 1)
  node.set(update)
  const first = slice(node)
  const second = slice(node)
  request.resolve(3)
  expect(await first).toBe(4)
  expect(await second).toBe(4)
  expect(val(node)).toBe(4)
  expect(update).toHaveBeenCalledTimes(1)
})

test('旧片段的 mapper 返回来源时，不接管当前节点的观察', async () => {
  const request = Promise.withResolvers<number>()
  const input = createState(request.promise)
  const first = createState(10)
  const second = createState(20)
  const node = state(input, value => value === 3 ? first : second)
  const part = slice(node)
  input.set(7)
  flush()
  request.resolve(3)
  expect(await part).toBe(10)
  expect(val(node)).toBe(20)
  first.set(11)
  flush()
  expect(val(node)).toBe(20)
  second.set(21)
  flush()
  expect(val(node)).toBe(21)
})

test('函数分支切换后，旧片段迟到不覆盖当前分支', async () => {
  const request = Promise.withResolvers<number>()
  const selected = createState(true)
  const first = createState(request.promise)
  const second = createState(20)
  const node = state(() => val(selected) ? val(first) : val(second))
  const part = slice(node)
  selected.set(false)
  flush()
  expect(val(node)).toBe(20)
  request.resolve(3)
  expect(await part).toBe(3)
  expect(val(node)).toBe(20)
  first.set(11)
  flush()
  expect(val(node)).toBe(20)
})

test('同步计算错误通过 rejected Promise 交付，不同步抛出', async () => {
  const error = new Error('同步计算失败')
  const node = state(() => { throw error })
  let promise!: Promise<never>
  expect(() => { promise = slice(node) }).not.toThrow()
  await expect(promise).rejects.toBe(error)
})

test('同一未完成计算的并行片段复用 producer，就绪时仅执行一次原生重试', async () => {
  const request = Promise.withResolvers<number>()
  const scope = createRoot(dispose => {
    const input = createState(request.promise)
    const calculate = vi.fn(() => val(input))
    return { node: state(calculate), calculate, dispose }
  })
  try {
    expect(scope.calculate).not.toHaveBeenCalled()
    const first = slice(scope.node)
    expect(scope.calculate).toHaveBeenCalledTimes(1)
    const second = slice(scope.node)
    expect(scope.calculate).toHaveBeenCalledTimes(1)
    request.resolve(3)
    expect(await first).toBe(3)
    expect(await second).toBe(3)
    expect(scope.calculate).toHaveBeenCalledTimes(2)
    expect(val(scope.node)).toBe(3)
    expect(await slice(scope.node)).toBe(3)
    expect(scope.calculate).toHaveBeenCalledTimes(2)
  } finally { scope.dispose() }
})

test('函数返回 State 的并行片段固定同一工作，不改选后来切换的分支', async () => {
  const request = Promise.withResolvers<number>()
  const scope = createRoot(dispose => {
    const choose = createState(true)
    const first = createState(request.promise)
    const second = state(7)
    const node = state(() => val(choose) ? first : second)
    return { choose, first, node, dispose }
  })
  try {
    const first = slice(scope.node)
    const second = slice(scope.node)
    scope.choose.set(false)
    flush()
    expect(val(scope.node)).toBe(7)
    request.resolve(3)
    expect(await first).toBe(3)
    expect(await second).toBe(3)
    expect(val(scope.node)).toBe(7)
    scope.first.set(4)
    flush()
    expect(val(scope.node)).toBe(7)
  } finally { scope.dispose() }
})

test('相对更新等待 State 完成后继续后继，当前值与片段共同得到最终结果', async () => {
  const request = Promise.withResolvers<number>()
  const scope = createRoot(dispose => {
    const node = state(1)
    const waiting = state(request.promise)
    return { node, waiting, dispose }
  })
  const first = vi.fn((value: number) => value + 1)
  const pending = vi.fn(() => scope.waiting)
  const last = vi.fn((value: number) => value + 1)
  try {
    scope.node.set(first).set(pending).set(last)
    const current = slice(scope.node)
    expect(val(scope.node)).toBe(2)
    expect(first).toHaveBeenCalledTimes(1)
    expect(pending).toHaveBeenCalledTimes(1)
    expect(last).not.toHaveBeenCalled()
    request.resolve(10)
    expect(await current).toBe(11)
    flush()
    expect(val(scope.node)).toBe(11)
    expect(await slice(scope.node)).toBe(11)
    expect(first).toHaveBeenCalledTimes(1)
    expect(pending).toHaveBeenCalledTimes(1)
    expect(last).toHaveBeenCalledTimes(1)
  } finally { scope.dispose() }
})

test('嵌套等待首次完成仍是同一工作，片段和当前值共享成功对象', async () => {
  const request = Promise.withResolvers<number>()
  const scope = createRoot(dispose => {
    const input = state(request.promise)
    const calculateChild = vi.fn(() => val(input))
    const child = state(calculateChild)
    const calculateParent = vi.fn(() => ({ n: val(child) }))
    return { node: state(calculateParent), calculateChild, calculateParent, dispose }
  })
  try {
    const first = slice(scope.node)
    const second = slice(scope.node)
    expect(scope.calculateChild).toHaveBeenCalledTimes(1)
    expect(scope.calculateParent).toHaveBeenCalledTimes(1)
    request.resolve(3)
    const firstResult = await first
    const secondResult = await second
    flush()
    expect(firstResult).toEqual({ n: 3 })
    expect(secondResult).toBe(firstResult)
    expect(val(scope.node)).toBe(firstResult)
    expect(await slice(scope.node)).toBe(firstResult)
    expect(scope.calculateChild).toHaveBeenCalledTimes(2)
    expect(scope.calculateParent).toHaveBeenCalledTimes(2)
  } finally { scope.dispose() }
})


test('原生分支更新不提前生产 Promise，两个静态片段各自等待原请求', async () => {
  const firstRequest = Promise.withResolvers<number>()
  const secondRequest = Promise.withResolvers<number>()
  let calls = 0
  const scope = createRoot(dispose => {
    const [choose, setChoose] = createNativeSignal(true)
    const node = state(() => {
      calls++
      return choose() ? firstRequest.promise : secondRequest.promise
    })
    return { node, setChoose, dispose }
  })
  try {
    const first = slice(scope.node)
    expect(calls).toBe(1)
    scope.setChoose(false)
    flush()
    expect(calls).toBe(1)
    const second = slice(scope.node)
    expect(calls).toBe(2)
    secondRequest.resolve(7)
    expect(await second).toBe(7)
    expect(val(scope.node)).toBe(7)
    expect(calls).toBe(2)
    firstRequest.resolve(3)
    expect(await first).toBe(3)
    expect(val(scope.node)).toBe(7)
    expect(await slice(scope.node)).toBe(7)
    expect(calls).toBe(2)
  } finally { scope.dispose() }
})

/** 完成值与待办独立的公开行为；检查回调执行与对象身份，不观察私有队列。 */
import { NotReadyError, createRoot, flush, until } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createState } from '../tools/createState'
import type { State } from '../index'
import { state } from '../tools/state'
import { val } from '../tools/val'
import { slice } from '../tools/slice'
import { createEffect } from '../../createEffect'
import { stateHistoryStack } from '../plugins/stateHistoryStack'

/**
 * 等到下一轮定时器触发，检查异步操作是否仍未结束。
 * @param promise - 要检查的异步操作
 * @returns 检查通过时完成，操作提前成功或失败时拒绝
 */
async function expectPending(promise: PromiseLike<unknown>) {
  const settled = vi.fn()
  void promise.then(settled, settled)
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(settled).not.toHaveBeenCalled()
}

test('切片只固定待办，首次消费才执行，并发与重复消费共享同一结果', async () => {
  /** 稍后才由旧切片启动的请求。 */
  const request = Promise.withResolvers<{ count: number }>()
  const start = vi.fn(() => request.promise)
  const finish = vi.fn((value: { count: number }) => ({ count: value.count + 1 }))
  const node = createState({ count: 1 })
  node.set(start)
  node.set(finish)
  const first = slice(node)
  node.set({ count: 7 })
  flush()
  await Promise.resolve()
  expect(start).not.toHaveBeenCalled()
  expect(finish).not.toHaveBeenCalled()

  const left = first.then(value => value)
  const right = Promise.resolve(first)
  request.resolve({ count: 10 })
  const result = await left
  expect(result).toEqual({ count: 11 })
  expect(await right).toBe(result)
  expect(await first).toBe(result)
  expect(start).toHaveBeenCalledTimes(1)
  expect(finish).toHaveBeenCalledTimes(1)
  expect(val(node)).toEqual({ count: 7 })
})

test('切片跨已知依赖固定上游工作，传播和切片都不执行转换', async () => {
  const input = createState(1)
  const update = vi.fn((n: number) => n + 1)
  const double = vi.fn((n: number) => n * 2)
  const local = createState(state(input, double))
  input.set(update)
  const first = slice(local)
  input.set(7)
  flush()
  await Promise.resolve()
  expect(update).not.toHaveBeenCalled()
  expect(double).not.toHaveBeenCalled()

  expect(await first).toBe(4)
  expect(update).toHaveBeenCalledTimes(1)
  expect(double).toHaveBeenCalledTimes(1)
  expect(val(local)).toBe(14)
})

test.each(['catch', 'finally'] as const)('切片的 %s 可以作为首次消费并保留原始错误', async method => {
  const error = new Error('切片读取失败')
  const fail = vi.fn(() => { throw error })
  const first = slice(createState(fail))
  await Promise.resolve()
  expect(fail).not.toHaveBeenCalled()

  const handler = vi.fn()
  if (method === 'catch') {
    await first.catch(handler)
    expect(handler).toHaveBeenCalledWith(error)
  } else {
    await expect(first.finally(handler)).rejects.toBe(error)
    expect(handler).toHaveBeenCalledOnce()
  }
  await expect(first).rejects.toBe(error)
  expect(fail).toHaveBeenCalledTimes(1)
})

test('set 直接指定的 State 在切片时固定旧工作，当前节点继续跟随', async () => {
  const source = createState(1)
  const add = vi.fn((n: number) => n + 1)
  const local = createState(0)
  source.set(add)
  local.set(source)
  const old = slice(local)
  source.set(7)
  flush()
  expect(add).not.toHaveBeenCalled()
  expect(await old).toBe(2)
  expect(val(local)).toBe(7)
  source.set(8)
  expect(val(local)).toBe(8)
  expect(add).toHaveBeenCalledTimes(1)
})

for (const initial of [1, undefined, null, false, 0, '', { count: 1 }]) {
  test(`已知完成值 ${String(initial)} 在新请求等待期间保持身份`, async () => {
    const request = Promise.withResolvers<unknown>()
    const node = createState<unknown>(initial)
    try {
      // 即使没读过，也要保留传入的初始值。
      node.set(request.promise)
      flush()
      expect(val(node)).toBe(initial)
      const current = slice(node)
      expect(current).toBeInstanceOf(Promise)
      const awaited = node.then(value => value)
      await expectPending(current)
      await expectPending(awaited)
      expect(val(node)).toBe(initial)
      request.resolve(3)
      expect(await current).toBe(3)
      expect(await awaited).toBe(3)
      await until(() => val(node) === 3)
      expect(val(node)).toBe(3)
    } finally {
      request.resolve(3)
    }
  })
}

test('同步新值更新完成值，异步请求只在完成后替换它', async () => {
  const request = Promise.withResolvers<{ count: number }>()
  const first = { count: 1 },
    second = { count: 2 },
    third = { count: 3 }
  const node = createState(first)
  expect(val(node)).toBe(first)
  node.set(second)
  flush()
  expect(val(node)).toBe(second)
  node.set(request.promise)
  flush()
  expect(val(node)).toBe(second)
  const current = slice(node)
  await expectPending(current)
  expect(val(node)).toBe(second)
  request.resolve(third)
  expect(await current).toBe(third)
  await until(() => val(node) === third)
  expect(val(node)).toBe(third)
  expect(await node).toBe(third)
})

test('从未获得值的请求仍等待本次片段，后续写入不改选旧请求', async () => {
  const request = Promise.withResolvers<number>()
  const node = createState(request.promise)
  expect(() => val(node)).toThrow(NotReadyError)
  const current = slice(node)
  expect(current).toBeInstanceOf(Promise)
  node.set(7)
  flush()
  expect(val(node)).toBe(7)
  request.resolve(3)
  expect(await current).toBe(3)
  expect(val(node)).toBe(7)
})

test.each([
  ['同步值', () => state(3)],
  ['函数来源', () => state(() => 3)],
  ['Promise 来源', () => state(Promise.resolve(3))],
  ['返回 Promise 的函数', () => state(() => Promise.resolve(3))],
] as const)('%s 的片段始终返回完成值 Promise', async (_name, build) => {
  const node = build()
  expectTypeOf(node).toEqualTypeOf<State<number>>()
  const result = slice(node)
  expect(result).toBeInstanceOf(Promise)
  expectTypeOf(result).toEqualTypeOf<Promise<number>>()
  expect(await result).toBe(3)
  expect(await node).toBe(3)
  expect(val(node)).toBe(3)
})

test('来源与 mapper 未读不执行，重复读取成功对象不重算', async () => {
  const scope = createRoot(dispose => {
    const input = createState(1)
    const initialize = vi.fn(() => ({ count: val(input) }))
    const mapper = vi.fn((value: { count: number }) => ({
      count: value.count * 2,
    }))
    /** 原函数来源只构建一次，映射消费同一节点。 */
    const source = state(initialize)
    return {
      input,
      initialize,
      mapper,
      node: state(source, mapper),
      dispose,
    }
  })
  try {
    flush()
    expect(scope.initialize).not.toHaveBeenCalled()
    expect(scope.mapper).not.toHaveBeenCalled()
    scope.input.set(2)
    flush()
    expect(scope.initialize).not.toHaveBeenCalled()
    expect(scope.mapper).not.toHaveBeenCalled()
    const first = val(scope.node)
    expect(first).toEqual({ count: 4 })
    expect(val(scope.node)).toBe(first)
    expect(await slice(scope.node)).toBe(first)
    expect(scope.initialize).toHaveBeenCalledTimes(1)
    expect(scope.mapper).toHaveBeenCalledTimes(1)
    scope.input.set(3)
    flush()
    expect(scope.initialize).toHaveBeenCalledTimes(1)
    expect(scope.mapper).toHaveBeenCalledTimes(1)
    const second = val(scope.node)
    expect(second).toEqual({ count: 6 })
    expect(second).not.toBe(first)
    expect(await scope.node).toBe(second)
    expect(scope.initialize).toHaveBeenCalledTimes(2)
    expect(scope.mapper).toHaveBeenCalledTimes(2)
  } finally {
    scope.dispose()
  }
})

test('普通值直接赋值覆盖未读相对更新，不执行已退出的待办', async () => {
  const update = vi.fn((value: { count: number }) => ({
    count: value.count + 1,
  }))
  const node = createState({ count: 1 })
  const replacement = { count: 9 }
  node.set(update)
  node.set(replacement)
  flush()
  expect(await slice(node)).toBe(replacement)
  expect(val(node)).toBe(replacement)
  expect(update).not.toHaveBeenCalled()
})

test('直接写入的 Promise 等待期间可消费旧待办，完成后只在下次读取执行后来追加的函数', async () => {
  const request = Promise.withResolvers<number>()
  const prefix = vi.fn((n: number) => n + 1)
  const suffix = vi.fn((n: number) => n * 2)
  const node = createState(1)
  node.set(prefix)
  node.set(request.promise)
  expect(prefix).not.toHaveBeenCalled()
  expect(val(node)).toBe(2)
  expect(val(node)).toBe(2)
  const selected = slice(node)
  node.set(suffix)
  request.resolve(10)
  expect(await selected).toBe(10)
  expect(suffix).not.toHaveBeenCalled()
  expect(val(node)).toBe(20)
  expect(val(node)).toBe(20)
  expect(prefix).toHaveBeenCalledTimes(1)
  expect(suffix).toHaveBeenCalledTimes(1)
})

test('直接写入的 Promise 先完成即替换当前值，旧切片保留原待办', async () => {
  const request = Promise.withResolvers<number>()
  const prefix = vi.fn((n: number) => n + 1)
  const suffix = vi.fn((n: number) => n * 2)
  const node = createState(1, { plugin: [stateHistoryStack] })
  node.set(prefix)
  const old = slice(node)
  node.set(request.promise)
  node.set(suffix)
  request.resolve(10)
  await request.promise
  flush()
  // 历史记录可观察完成值已替换，无需提前读取节点。
  expect(node.prev).toBe(1)
  expect(prefix).not.toHaveBeenCalled()
  expect(suffix).not.toHaveBeenCalled()
  expect(val(node)).toBe(20)
  expect(node.prev).toBe(10)
  expect(prefix).not.toHaveBeenCalled()
  expect(await old).toBe(2)
  expect(await old).toBe(2)
  expect(val(node)).toBe(20)
  expect(prefix).toHaveBeenCalledTimes(1)
  expect(suffix).toHaveBeenCalledTimes(1)
})

test('成功的相对前缀更新完成值，后续异步步骤不跳过或重放', async () => {
  const request = Promise.withResolvers<{ count: number }>()
  const first = vi.fn((value: { count: number }) => ({
    count: value.count + 1,
  }))
  const pending = vi.fn((_value: { count: number }) => request.promise)
  const last = vi.fn((value: { count: number }) => ({ count: value.count + 1 }))
  const node = createState({ count: 1 })
  node.set(first)
  node.set(pending)
  node.set(last)
  flush()
  expect(first).not.toHaveBeenCalled()
  expect(pending).not.toHaveBeenCalled()
  expect(last).not.toHaveBeenCalled()
  expect(val(node)).toEqual({ count: 2 })
  const prefix = val(node)
  expect(val(node)).toBe(prefix)
  const current = slice(node)
  await expectPending(current)
  expect(val(node)).toBe(prefix)
  expect(first).toHaveBeenCalledTimes(1)
  expect(pending).toHaveBeenCalledTimes(1)
  expect(last).not.toHaveBeenCalled()
  request.resolve({ count: 10 })
  const captured = await current
  expect(captured).toEqual({ count: 11 })
  await until(() => val(node).count === 11)
  const result = val(node)
  expect(captured).toBe(result)
  expect(await node).toBe(result)
  expect(first).toHaveBeenCalledTimes(1)
  expect(pending).toHaveBeenCalledTimes(1)
  expect(last).toHaveBeenCalledTimes(1)
})

test('自动消费者只交付每次成功结果一次，旁读不重复派发业务动作', async () => {
  const request = Promise.withResolvers<number>()
  const mapperInput = createState(1)
  const mapper = vi.fn((value: number) => value * 2)
  const action = vi.fn()
  const scope = createRoot(dispose => {
    const node = state(mapperInput, mapper)
    createEffect(node, action)
    return { node, dispose }
  })
  try {
    flush()
    expect(action.mock.calls.map(([value]) => value)).toEqual([2])
    expect(mapper).toHaveBeenCalledTimes(1)
    expect(val(scope.node)).toBe(2)
    expect(await slice(scope.node)).toBe(2)
    expect(action).toHaveBeenCalledTimes(1)
    mapperInput.set(request.promise)
    flush()
    expect(mapper).toHaveBeenCalledTimes(1)
    expect(action).toHaveBeenCalledTimes(1)
    expect(val(scope.node)).toBe(2)
    const current = slice(scope.node)
    await expectPending(current)
    expect(val(scope.node)).toBe(2)
    expect(action).toHaveBeenCalledTimes(1)
    expect(mapper).toHaveBeenCalledTimes(1)
    request.resolve(2)
    expect(await current).toBe(4)
    await until(() => val(scope.node) === 4)
    flush()
    expect(action.mock.calls.map(([value]) => value)).toEqual([2, 4])
    expect(mapper).toHaveBeenCalledTimes(2)
    expect(val(scope.node)).toBe(4)
    expect(action).toHaveBeenCalledTimes(2)
  } finally {
    scope.dispose()
  }
})

test('已有完成值的片段仍等待捕获待办，后续写入不进入旧片段', async () => {
  const request = Promise.withResolvers<number>()
  const node = createState(1)
  node.set(request.promise)
  flush()
  expect(val(node)).toBe(1)
  const current = slice(node)
  await expectPending(current)
  node.set(7)
  flush()
  expect(val(node)).toBe(7)
  request.resolve(3)
  expect(await current).toBe(3)
  expect(val(node)).toBe(7)
  expect(await node).toBe(7)
})
/** val 在派生函数内仍读取同步完成值，slice 等待整份产物。 */
test.each([true, false])(
  '首次映射可用上游当前完成值，片段仍等待新结果，提前声明 %s',
  async declareFirst => {
    const request = Promise.withResolvers<number>()
    const base = createState(5)
    const mapper = vi.fn((value: number) => ({ count: value * 2 }))
    const before = declareFirst ? state(() => mapper(val(base))) : undefined
    base.set(request.promise)
    flush()
    const mapped = before ?? state(() => mapper(val(base)))
    expect(mapper).not.toHaveBeenCalled()
    const first = val(mapped)
    expect(first).toEqual({ count: 10 })
    expect(val(mapped)).toBe(first)
    expect(mapper.mock.calls.map(([value]) => value)).toEqual([5])
    const current = slice(mapped)
    await expectPending(current)
    expect(val(mapped)).toBe(first)
    expect(mapper).toHaveBeenCalledTimes(1)
    request.resolve(7)
    const final = await current
    expect(final).toEqual({ count: 14 })
    expect(val(mapped)).toBe(final)
    expect(mapper.mock.calls.map(([value]) => value)).toEqual([5, 7])
  },
)

test('显式来源的完成值属于各自节点，上游尚无值不抹除本地完成值', async () => {
  const first = Promise.withResolvers<number>()
  const next = Promise.withResolvers<number>()
  const root = createState(first.promise)
  const child = createState(root)
  child.set(9)
  flush()
  expect(val(child)).toBe(9)
  root.set(next.promise)
  flush()
  expect(val(child)).toBe(9)
  expect(() => val(root)).toThrow(NotReadyError)
  const current = slice(child)
  await expectPending(current)
  next.resolve(3)
  expect(await current).toBe(3)
  expect(val(child)).toBe(3)
  expect(val(root)).toBe(3)
})


test('已消费的多层链在更新后仍保持惰性，读取一次后继续复用结果', () => {
  /** 第一项相对更新。 */
  const addOne = vi.fn((value: number) => value + 1)

  /** 第二项相对更新。 */
  const addTwo = vi.fn((value: number) => value + 2)

  /** 中间层的业务计算。 */
  const multiply = vi.fn((value: number) => value * 2)

  /** 最下游用对象结果标记重复读取是否重算。 */
  const wrap = vi.fn((value: number) => ({ value }))

  /** 已经通过首次读取建立依赖的三层链。 */
  const scope = createRoot(dispose => {
    /** 接收相对更新的根节点。 */
    const input = createState(1)

    const doubled = createState(() => multiply(val(input)))

    const third = createState(() => wrap(val(doubled)))

    return { input, doubled, third, dispose }
  })

  try {
    expect(val(scope.third)).toEqual({ value: 2 })
    expect(multiply).toHaveBeenCalledTimes(1)
    expect(wrap).toHaveBeenCalledTimes(1)
    scope.input.set(addOne)
    scope.input.set(addTwo)
    flush()
    expect(addOne).not.toHaveBeenCalled()
    expect(addTwo).not.toHaveBeenCalled()
    expect(multiply).toHaveBeenCalledTimes(1)
    expect(wrap).toHaveBeenCalledTimes(1)

    /** 这次消费完成后保存的同一对象。 */
    const selected = val(scope.third)

    expect(selected).toEqual({ value: 8 })
    expect(addOne).toHaveBeenCalledExactlyOnceWith(1)
    expect(addTwo).toHaveBeenCalledExactlyOnceWith(2)
    expect(multiply).toHaveBeenCalledTimes(2)
    expect(wrap).toHaveBeenCalledTimes(2)
    expect(val(scope.third)).toBe(selected)
    expect(val(scope.doubled)).toBe(8)
    expect(val(scope.input)).toBe(4)
    expect(multiply).toHaveBeenCalledTimes(2)
    expect(wrap).toHaveBeenCalledTimes(2)
  } finally {
    scope.dispose()
  }
})

/** State 的 Promise 接入沿用原生回调、等待与作用域行为。 */
import {
  NotReadyError,
  createEffect,
  createMemo,
  createRoot,
  createSignal as createNativeSignal,
  flush,
} from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createState } from '../tools/createState'
import { state } from '../tools/state'
import { val } from '../tools/val'
import { slice } from '../tools/slice'

test('已完成派生的slice接管上游当时连通的Promise链，等待完成后交20', async () => {
  const pending = Promise.withResolvers<number>()
  const scope = createRoot(dispose => {
    const upstream = state(1)
    const derived = state(() => val(upstream) * 2)
    return { upstream, derived, dispose }
  })
  try {
    expect(val(scope.derived)).toBe(2)
    scope.upstream.set(pending.promise)
    let completed = false
    const first = slice(scope.derived).then(value => {
      completed = true
      return value
    })
    await Promise.resolve()
    expect(completed).toBe(false)
    pending.resolve(10)
    expect(await first).toBe(20)
  } finally {
    pending.resolve(10)
    scope.dispose()
  }
})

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
  await expect(
    node.then(() => {
      throw error
    }),
  ).rejects.toBe(error)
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
  const node = state(() => (val(input) === 1 ? request.promise : 7))
  const waiting = slice(node).then(value => value)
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
  expectTypeOf<Awaited<typeof node>>().toEqualTypeOf<{
    promise: Promise<number>
  }>()
  let fieldSettled = false
  request.promise.then(() => {
    fieldSettled = true
  })
  const value = await node
  expect(value).toBe(original)
  expect(value.promise).toBe(request.promise)
  expect(fieldSettled).toBe(false)
  request.resolve(5)
  expect(await value.promise).toBe(5)
})

test('追踪计算中注册 then 使用独立读取，不订阅注册位置的上游', async () => {
  const count = createState(2)
  let registrations = 0
  let pending!: PromiseLike<number>
  const scope = createRoot(dispose => {
    const registered = createMemo(() => {
      registrations++
      pending = count.then(value => value * 2)
      return '已登记'
    })
    return { registered, dispose }
  })
  try {
    expect(scope.registered()).toBe('已登记')
    expect(await pending).toBe(4)
    expect(registrations).toBe(1)
    count.set(3)
    flush()
    expect(scope.registered()).toBe('已登记')
    expect(registrations).toBe(1)
    expect(await count).toBe(3)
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

test('直接 State 输入的产物不被后续写入改选', async () => {
  /** 尚未完成的上游请求。 */
  const request = Promise.withResolvers<number>()

  /** 直接传入的上游节点。 */
  const input = createState(request.promise)

  /** 跟随上游的独立节点。 */
  const node = createState(input)

  /** 已经交出的上游当次产物。 */
  const first = slice(node)
  input.set(7)
  flush()
  request.resolve(3)
  expect(await first).toBe(3)
  expect(val(node)).toBe(7)
})

test.each(['消费切片', '预读当前值'] as const)(
  '%s 后已读取的 State 产物继续完成，后续覆盖只替换当前输入',
  async mode => {
    const request = Promise.withResolvers<number>()
    const input = createState(request.promise)
    const node = state(() => val(input))
    if (mode === '预读当前值') expect(() => val(node)).toThrow(NotReadyError)
    const first = slice(node)
    const second = slice(node)
    const reading = mode === '消费切片' ? first.then(value => value) : first
    input.set(7)
    flush()
    request.resolve(3)
    expect(await reading).toBe(3)
    expect(await second).toBe(3)
    expect(val(node)).toBe(7)
  },
)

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

test.each([
  { pendingFirst: false, useTool: false },
  { pendingFirst: true, useTool: false },
  { pendingFirst: false, useTool: true },
  { pendingFirst: true, useTool: true },
])('数组输入选定当次产物，等待项在首位$pendingFirst，使用state工具$useTool', async ({ pendingFirst, useTool }) => {
  /** 同步输入在切片时已有的值。 */
  const current = createState(1)

  /** 同一批输入中尚未完成的请求。 */
  const request = Promise.withResolvers<number>()

  /** 由请求提供的异步输入。 */
  const pending = createState(request.promise)

  /** 无论顺序如何，首次读取就要选定全部输入。 */
  const inputs = pendingFirst ? [pending, current] as const : [current, pending] as const

  /** 输入完成后只执行一次的组合计算。 */
  const sideEffect = vi.fn(([a, b]: readonly [number, number]) => a + b)

  /** 组合输入的当前节点。 */
  const node = useTool ? state(inputs, sideEffect) : createState(inputs, sideEffect)

  /** 已交出的当次完整产物。 */
  const first = slice(node)
  current.set(7)
  flush()
  expect(sideEffect).not.toHaveBeenCalled()
  request.resolve(3)
  expect(await first).toBe(4)
  expect(val(node)).toBe(10)
  expect(sideEffect).toHaveBeenCalledTimes(2)
})

test('State 数组读取不覆盖函数 compute 的一次构造结果', async () => {
  /** 构造时先交付的完成值。 */
  const compute = vi.fn(() => 1)

  /** 数组中仍在等待的输入。 */
  const request = Promise.withResolvers<number>()

  /** 读取阶段等待数组，不重跑构造计算。 */
  const node = createState(compute, [createState(request.promise)] as const)
  expect(compute).toHaveBeenCalledTimes(1)
  expect(val(node)).toBe(1)

  /** 数组所选的完整产物。 */
  const first = slice(node)
  request.resolve(3)
  expect(await first).toEqual([3])
  expect(val(node)).toEqual([3])
  expect(compute).toHaveBeenCalledTimes(1)
})

test('异步输入完成后返回 State，后续跟随不重跑转换', async () => {
  /** 尚未完成的明确输入。 */
  const request = Promise.withResolvers<number>()

  /** 转换返回的节点。 */
  const returned = createState(10)

  /** 只在输入完成后执行的转换。 */
  const sideEffect = vi.fn(() => returned)

  /** 持续跟随输入及其返回值的节点。 */
  const node = state(createState(request.promise), sideEffect)

  /** 当前完整产物，不等待之后的返回值更新。 */
  const first = slice(node)
  request.resolve(3)
  expect(await first).toBe(10)
  returned.set(11)
  flush()
  expect(val(node)).toBe(11)
  expect(sideEffect).toHaveBeenCalledTimes(1)
})

test('原生来源等待完成后生成对象，并行片段共享成功结果', async () => {
  const request = Promise.withResolvers<number>()
  const input = createState(request.promise)
  const compute = vi.fn(() => ({ value: val(input) }))
  const node = state(compute)
  const firstSlice = slice(node)
  const secondSlice = slice(node)
  expect(() => val(node)).toThrow(NotReadyError)
  request.resolve(3)
  const first = await firstSlice
  expect(first).toEqual({ value: 3 })
  expect(await secondSlice).toBe(first)
  expect(val(node)).toBe(first)
  expect(await slice(node)).toBe(first)
  const completedCalls = compute.mock.calls.length
  expect(val(node)).toBe(first)
  expect(compute).toHaveBeenCalledTimes(completedCalls)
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

test.each(['下次 val', '第二次 slice'] as const)(
  '第一次读取不接管后来追加的待办，由%s接管',
  async consumeLate => {
    const request = Promise.withResolvers<number>()
    const node = createState(1)
    const prefix = vi.fn((value: number) => value + 1)
    const pending = vi.fn(() => request.promise)
    const suffix = vi.fn((value: number) => value + 1)
    const late = vi.fn((value: number) => value + 100)
    node.set(prefix).set(pending).set(suffix)
    expect(val(node)).toBe(2)
    const first = slice(node)
    node.set(late)
    expect(late).not.toHaveBeenCalled()
    const second = consumeLate === '第二次 slice' ? slice(node) : undefined
    expect(late).not.toHaveBeenCalled()
    request.resolve(10)
    expect(await first).toBe(11)
    if (second) expect(await second).toBe(111)
    else expect(late).not.toHaveBeenCalled()
    expect(val(node)).toBe(111)
    expect(prefix).toHaveBeenCalledTimes(1)
    expect(pending).toHaveBeenCalledTimes(1)
    expect(suffix).toHaveBeenCalledTimes(1)
    expect(late).toHaveBeenCalledTimes(1)
  },
)

test('新 Promise 等待时可读旧前缀，先完成后跳过受旧请求阻挡的待办', async () => {
  const oldRequest = Promise.withResolvers<number>()
  const replacement = Promise.withResolvers<number>()
  const node = createState(1)
  const startOld = vi.fn(() => oldRequest.promise)
  const oldSuffix = vi.fn((value: number) => value + 1)
  const abandoned = vi.fn((value: number) => value + 100)
  node.set(startOld).set(oldSuffix)
  const first = slice(node)
  node.set(abandoned).set(replacement.promise)
  expect(startOld).not.toHaveBeenCalled()
  expect(val(node)).toBe(1)
  expect(startOld).toHaveBeenCalledTimes(1)
  const second = slice(node)
  replacement.resolve(20)
  oldRequest.resolve(10)
  expect(await second).toBe(20)
  expect(await first).toBe(11)
  expect(val(node)).toBe(20)
  expect(oldSuffix).toHaveBeenCalledTimes(1)
  expect(abandoned).not.toHaveBeenCalled()
})

test('旧片段的 mapper 返回来源时，不接管当前节点的观察', async () => {
  const request = Promise.withResolvers<number>()
  const input = createState(request.promise)
  const first = createState(10)
  const second = createState(20)
  const node = state(input, value => {
    return value === 3 ? first : second
  })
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

test.each([true, false])('切片恢复后等待新读到的输入，第二项已有完成值为 %s', async hasPrefix => {
  const first = Promise.withResolvers<number>()
  const second = Promise.withResolvers<number>()
  const a = createState(first.promise)
  const b = hasPrefix ? createState(1).set(second.promise) : createState(second.promise)
  const reached = Promise.withResolvers<void>()
  const node = state(() => {
    const left = val(a)
    reached.resolve()
    return left + val(b)
  })
  const part = slice(node).then(value => value)
  first.resolve(10)
  await reached.promise
  if (hasPrefix) expect(val(node)).toBe(11)
  second.resolve(20)
  expect(await part).toBe(30)
  expect(val(node)).toBe(30)
})

test.each([
  { first: '先读项', middle: 12, values: [3, 12, 30], calls: 3 },
  { first: '后读项', middle: 3, values: [3, 30], calls: 2 },
])('$first先恢复时按读取顺序发布当前值，切片仍等待完整结果', async ({ first, middle, values, calls }) => {
  const firstRequest = Promise.withResolvers<number>()
  const secondRequest = Promise.withResolvers<number>()
  const observed: number[] = []
  const scope = createRoot(dispose => {
    const a = createState(1)
    const b = createState(2)
    const calculate = vi.fn(() => val(a) + val(b))
    const node = state(calculate)
    createEffect(() => val(node), value => {
      observed.push(value)
    })
    return { a, b, calculate, node, dispose }
  })
  try {
    flush()
    expect(observed).toEqual([3])
    scope.a.set(firstRequest.promise)
    scope.b.set(secondRequest.promise)
    const deliver = vi.fn((value: number) => value)
    const part = slice(scope.node).then(deliver)
    if (first === '先读项') {
      firstRequest.resolve(10)
      await firstRequest.promise
    } else {
      secondRequest.resolve(20)
      await secondRequest.promise
    }
    flush()
    expect(observed).toEqual(values.slice(0, -1))
    expect(val(scope.node)).toBe(middle)
    expect(deliver).not.toHaveBeenCalled()

    firstRequest.resolve(10)
    secondRequest.resolve(20)
    expect(await part).toBe(30)
    flush()
    expect(observed).toEqual(values)
    expect(scope.calculate).toHaveBeenCalledTimes(calls)
  } finally {
    scope.dispose()
  }
})

test('上游切片先于仍在等待另一项请求的派生切片交付', async () => {
  const first = Promise.withResolvers<number>()
  const second = Promise.withResolvers<number>()
  const observed = vi.fn()
  const scope = createRoot(dispose => {
    const a = createState(1)
    const b = createState(2)
    const node = state(() => val(a) + val(b))
    createEffect(() => val(node), observed)
    return { a, b, node, dispose }
  })
  try {
    flush()
    scope.a.set(first.promise)
    scope.b.set(second.promise)
    const derivedDelivered = vi.fn((value: number) => value)
    const derived = slice(scope.node).then(derivedDelivered)
    const upstreamDelivered = vi.fn()
    const upstreamResult = slice(scope.a).then(upstreamDelivered)
    flush()
    expect(upstreamDelivered).not.toHaveBeenCalled()
    expect(derivedDelivered).not.toHaveBeenCalled()

    first.resolve(10)
    await upstreamResult
    flush()
    expect(upstreamDelivered).toHaveBeenCalledExactlyOnceWith(10)
    expect(derivedDelivered).not.toHaveBeenCalled()
    expect(observed.mock.lastCall?.[0]).toBe(12)

    second.resolve(20)
    expect(await derived).toBe(30)
  } finally {
    first.resolve(10)
    second.resolve(20)
    scope.dispose()
  }
})

test.each(['成功', '失败'])('退出分支的请求%s仅交给旧切片，当前节点跟随新分支', async outcome => {
  const request = Promise.withResolvers<number>()
  const selected = createState(true)
  const first = createState(request.promise)
  const second = createState(20)
  const node = state(() => (val(selected) ? val(first) : val(second)))
  const part = slice(node).then(value => value)
  selected.set(false)
  flush()
  expect(val(node)).toBe(20)
  expect(await slice(node)).toBe(20)
  if (outcome === '成功') {
    request.resolve(3)
    expect(await part).toBe(3)
  } else {
    const error = new Error('旧分支失败')
    request.reject(error)
    await expect(part).rejects.toBe(error)
  }
  expect(val(node)).toBe(20)
  first.set(11)
  flush()
  expect(val(node)).toBe(20)
})

test.each(['初始函数', '更新函数'] as const)(
  '%s的同步错误由片段拒绝，重复读取不重跑同项',
  async kind => {
    const error = new Error('同步计算失败')
    let calls = 0
    const compute = (): number => {
      calls++
      throw error
    }
    const node =
      kind === '初始函数' ? state(compute) : createState(1).set(compute)
    let promise!: Promise<number>
    expect(() => {
      promise = slice(node)
    }).not.toThrow()
    await expect(promise).rejects.toBe(error)
    expect(calls).toBe(1)
    await expect(slice(node)).rejects.toBe(error)
    expect(calls).toBe(1)
    expect(() => val(node)).toThrow('同步计算失败')
    expect(calls).toBe(1)
  },
)

test('原生来源读取未就绪依赖时挂起，就绪后恢复正常计算', async () => {
  const request = Promise.withResolvers<number>()
  const input = createState(request.promise)
  const calculate = vi.fn(() => val(input) * 2)
  const node = state(calculate)
  expect(calculate).not.toHaveBeenCalled()
  expect(() => val(node)).toThrow(NotReadyError)
  const first = slice(node)
  request.resolve(3)
  expect(await first).toBe(6)
  expect(val(node)).toBe(6)
  const completedCalls = calculate.mock.calls.length
  expect(await slice(node)).toBe(6)
  expect(calculate).toHaveBeenCalledTimes(completedCalls)
})

test('函数返回 State 的并行片段固定同一工作，不改选后来切换的分支', async () => {
  const request = Promise.withResolvers<number>()
  const scope = createRoot(dispose => {
    const choose = createState(true)
    const first = createState(request.promise)
    const second = state(7)
    const node = state(() => (val(choose) ? first : second))
    return { choose, first, node, dispose }
  })
  try {
    const first = slice(scope.node)
    const second = slice(scope.node)
    const reading = first.then(value => value)
    scope.choose.set(false)
    flush()
    expect(val(scope.node)).toBe(7)
    request.resolve(3)
    expect(await reading).toBe(3)
    expect(await second).toBe(3)
    expect(val(scope.node)).toBe(7)
    scope.first.set(4)
    flush()
    expect(val(scope.node)).toBe(7)
  } finally {
    scope.dispose()
  }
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
  } finally {
    scope.dispose()
  }
})

test('嵌套原生来源等待完成，并行片段共享同一个成功对象', async () => {
  const request = Promise.withResolvers<number>()
  const input = state(request.promise)
  const child = state(() => val(input))
  const calculateParent = vi.fn(() => ({ n: val(child) }))
  const node = state(calculateParent)
  const first = slice(node)
  const second = slice(node)
  expect(() => val(node)).toThrow(NotReadyError)
  request.resolve(3)
  const firstResult = await first
  expect(firstResult).toEqual({ n: 3 })
  expect(await second).toBe(firstResult)
  expect(val(node)).toBe(firstResult)
  const completedCalls = calculateParent.mock.calls.length
  expect(await slice(node)).toBe(firstResult)
  expect(calculateParent).toHaveBeenCalledTimes(completedCalls)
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
    expect(calls).toBe(0)
    const firstRead = first.then(value => value)
    expect(calls).toBe(1)
    scope.setChoose(false)
    flush()
    expect(calls).toBe(1)
    const second = slice(scope.node)
    expect(calls).toBe(1)
    const secondRead = second.then(value => value)
    expect(calls).toBe(2)
    secondRequest.resolve(7)
    expect(await secondRead).toBe(7)
    expect(val(scope.node)).toBe(7)
    expect(calls).toBe(2)
    firstRequest.resolve(3)
    expect(await firstRead).toBe(3)
    expect(val(scope.node)).toBe(7)
    expect(await slice(scope.node)).toBe(7)
    expect(calls).toBe(2)
  } finally {
    scope.dispose()
  }
})

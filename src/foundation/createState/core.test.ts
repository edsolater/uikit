/** 验证 State 的统一异步读写、函数值与派生生命周期。 */
import { slice } from './tools/slice'
import {
  createRoot,
  createRenderEffect,
  createSignal,
  flush,
  NotReadyError,
  getOwner,
  resolve,
  runWithOwner,
  untrack,
  until,
} from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { state } from './tools'
import { createEffect } from '../createEffect'
import { mergeProps } from '../render'
import { val } from './tools/val'
import { createState } from './tools/createState'
import { isState } from './core'
import type { State } from './index'
import { stateHistoryStack } from './plugins/stateHistoryStack'
import type { Source } from './source'

test('字符串转换将空值显示为双横杠，保留其他值与同步读取语义', () => {
  /** 字符串显示与原始值的对照。 */
  const cases = [
    [undefined, '--'], [null, '--'], [0, '0'], [false, 'false'],
    ['', ''], ['正文', '正文'], [12, '12'], [NaN, 'NaN'],
    [{ unused: 3 }, '[object Object]'], [[1, 2], '1,2'],
  ] as const

  for (const [value, text] of cases) {
    /** 接受本次输入的节点。 */
    const node = createState(value)
    expect(`${node}`).toBe(text)
    expect(String(node)).toBe(text)
    expect(val(node)).toBe(value)
  }
  expect(String(val(createState(undefined)))).toBe('undefined')
  expect(String(val(createState(null)))).toBe('null')
  expect(Number(createState(null))).toBe(0)
  expect(Number(createState(undefined))).toBeNaN()
})

test('属性 State 的字符串转换按需计算一次，并跟随父值更新', () => {
  /** 检查来源按需执行及重复读取复用。 */
  const compute = vi.fn(() => ({ unused: 3 }))
  /** 提供属性节点的父 State。 */
  const remaining = createState(compute)
  expect(compute).not.toHaveBeenCalled()
  expect(`剩余 ${remaining.unused} 项`).toBe('剩余 3 项')
  expect(`剩余 ${remaining.unused} 项`).toBe('剩余 3 项')
  expect(compute).toHaveBeenCalledTimes(1)
  remaining.set({ unused: 5 })
  expect(`剩余 ${remaining.unused} 项`).toBe('剩余 5 项')
})

test('自动字符串转换在响应式消费中跟随更新', () => {
  createRoot(dispose => {
    /** 接受更新的空值或数字。 */
    const count = createState<number | undefined>(undefined)
    /** 收集每次自动转换的显示结果。 */
    const displayed: string[] = []
    createRenderEffect(() => `剩余 ${count} 项`, text => { displayed.push(text) })
    flush()
    runWithOwner(null, () => count.set(2))
    flush()
    expect(displayed).toEqual(['剩余 -- 项', '剩余 2 项'])
    dispose()
  })
})

test('set 保持惰性，手动 collapse 与读取共享一次计算', () => {
  /** 持有待办但尚未消费的节点。 */
  const node = createState(1)

  /** 检查本次更新仅计算一次。 */
  const increment = vi.fn((n: number) => n + 1)
  node.set(increment)
  expect(increment).not.toHaveBeenCalled()
  expect(node.collapse()).toBe(2)
  expect(node.collapse()).toBe(2)
  expect(val(node)).toBe(2)
  expect(increment).toHaveBeenCalledTimes(1)
})

test('手动 collapse 停在异步阻挡处，slice 继续等待完整结果', async () => {
  /** 阻挡后续更新的请求。 */
  const request = Promise.withResolvers<number>()

  /** 同步前缀与异步后缀属于同一节点。 */
  const node = createState(1)
  node.set(n => n + 1).set(() => request.promise).set(n => n + 1)
  expect(node.collapse()).toBe(2)
  expect(val(node)).toBe(2)
  /** 保留当前整份工作。 */
  const complete = slice(node)
  request.resolve(10)
  expect(await complete).toBe(11)
  expect(node.collapse()).toBe(11)
})

test('构造计算执行一次，普通值在返回实例前覆盖构造结果', () => {
  /** 构造计算读取的上游状态。 */
  const count = createState(3)

  /** 构造计算的执行次数。 */
  let computeCalls = 0

  /** 构造先得到 3，普通值 10 随即成为实例对外可读的值。 */
  const local = createState(10, {
    compute: () => {
      computeCalls++
      return val(count)
    },
    plugin: [stateHistoryStack],
  })

  expect(computeCalls).toBe(1)
  expect(val(local)).toBe(10)
  flush()
  expect(local.prev).toBeUndefined()

  count.set(4)
  flush()
  expect(val(local)).toBe(10)
  expect(local.prev).toBeUndefined()
  expect(computeCalls).toBe(1)
})

test('显式 undefined 在构造时覆盖 compute 的结果，后续读取保持 undefined', async () => {
  /** 构造计算仍然必须执行一次。 */
  let calls = 0
  /** undefined 是明确的最终输入，并非缺少读取来源。 */
  const node = createState(undefined, {
    compute: () => {
      calls++
      return 3
    },
  })
  expect(calls).toBe(1)
  expect(val(node)).toBeUndefined()
  expect(await slice(node)).toBeUndefined()
  expect(calls).toBe(1)
})

test('直接 State 元组在读取时交付各来源的最新值', () => {
  /** 元组中的数值状态。 */
  const count = createState(3)

  /** 元组中的文本状态。 */
  const label = createState('初始')

  /** 按需读取直接来源的 State。 */
  const local = createState(value => value, { compute: [count, label] })

  expectTypeOf(local).toEqualTypeOf<State<[number, string]>>()
  count.set(10)
  flush()
  expect(val(local)).toEqual([10, '初始'])
})

test('构造阶段发起的异步计算不能覆盖先完成的读取写入', async () => {
  /** 等待中的构造结果。 */
  const request = Promise.withResolvers<number>()

  /** 验证异步计算是否在构造中开始。 */
  let computeCalls = 0

  /** 读取时直接写入的 10 可以先于构造结果完成。 */
  const local = createState(10, {
    compute: async () => {
      computeCalls++
      return request.promise
    },
  })

  expect(computeCalls).toBe(1)
  expect(val(local)).toBe(10)
  request.resolve(3)
  expect(await request.promise).toBe(3)
  await Promise.resolve()
  flush()
  expect(await slice(local)).toBe(10)
  expect(computeCalls).toBe(1)
})

test('主动写入先完成时，当前值转向写入结果并保留到旧构造请求完成后', async () => {
  /** 尚未完成的构造结果。 */
  const request = Promise.withResolvers<number>()

  /** 构造工作与后续写入共用的实例。 */
  const local = createState(10, { compute: request.promise })

  local.set(7)
  flush()
  expect(val(local)).toBe(7)
  request.resolve(3)
  await request.promise
  flush()
  expect(await slice(local)).toBe(7)
})

test('先完成的构造结果可以在异步副作用等待期间读取', async () => {
  /** 独立完成的构造请求。 */
  const compute = Promise.withResolvers<number>()

  /** 首次读取时接管的副作用请求。 */
  const effect = Promise.withResolvers<number>()

  /** 两项异步工作分别交付构造值和覆盖值。 */
  const local = createState(effect.promise, { compute: compute.promise })

  /** 切片固定请求中的副作用结果。 */
  const pending = slice(local)

  compute.resolve(3)
  await compute.promise
  flush()
  expect(val(local)).toBe(3)

  effect.resolve(10)
  expect(await pending).toBe(10)
  expect(val(local)).toBe(10)
})

test('覆盖前取得的切片继续等待旧构造结果，完成后不改变当前值', async () => {
  /** 构造阶段已经接收的异步计算。 */
  const request = Promise.withResolvers<number>()

  /** 只消费构造结果的独立 State。 */
  const local = createState(value => value, { compute: request.promise })

  /** 写入前选中的构造切片。 */
  const beforeWrite = slice(local)

  local.set(7)
  flush()
  expect(val(local)).toBe(7)
  request.resolve(3)
  expect(await beforeWrite).toBe(3)
  expect(await slice(local)).toBe(7)
  expect(val(local)).toBe(7)
})

test('读取保留已完成值，切片等待本次副作用返回的 Promise', async () => {
  /** 决定这次副作用交付同步值还是等待请求。 */
  const active = createState(false)

  /** 新一轮副作用交付的结果。 */
  const request = Promise.withResolvers<number>()

  /** 用于核对副作用确实到读取时才执行。 */
  let effectCalls = 0

  /** 按当前依赖交付完成值或正在进行的异步结果。 */
  const local = createState(() => {
    effectCalls++
    return val(active) ? request.promise : 3
  })

  expect(effectCalls).toBe(0)
  expect(val(local)).toBe(3)
  expect(effectCalls).toBe(1)
  active.set(true)
  flush()
  expect(effectCalls).toBe(1)

  expect(val(local)).toBe(3)
  /** 该切片从调用时起就等待同一次异步更新。 */
  const pendingRead = slice(local)

  expect(effectCalls).toBe(2)
  request.resolve(4)
  expect(await pendingRead).toBe(4)
  expect(val(local)).toBe(4)
  expect(effectCalls).toBe(2)
})

test('首次读取启动异步副作用，等待期间保留构造完成值', async () => {
  /** 构造时提供初始结果的 State。 */
  const count = createState(3)

  /** 读取后才交付的新结果。 */
  const request = Promise.withResolvers<number>()

  /** 副作用实际收到的已完成值。 */
  const effectInputs: number[] = []

  /** 首次读取启动副作用，未完成时仍交付构造值。 */
  const local = createState(value => {
    expectTypeOf(value).toEqualTypeOf<number>()
    effectInputs.push(value)
    return request.promise
  }, { compute: () => val(count) })

  expect(val(local)).toBe(3)
  expect(effectInputs).toEqual([3])
  expect(val(local)).toBe(3)
  expect(effectInputs).toEqual([3])

  /** 在副作用尚未完成时固定的切片。 */
  const selected = slice(local)

  request.resolve(4)
  expect(await selected).toBe(4)
  expect(val(local)).toBe(4)
  expect(effectInputs).toEqual([3])
  expect(val(count)).toBe(3)
})

test('覆盖前切到的副作用继续完成，后续读取使用覆盖后的值', async () => {
  /** 首次读取时已经完成的构造值。 */
  const count = createState(3)

  /** 即将被覆盖的副作用工作。 */
  const request = Promise.withResolvers<number>()

  /** 先取构造值、再于读取时发起副作用的状态。 */
  const local = createState(() => request.promise, { compute: () => val(count) })

  expect(val(local)).toBe(3)
  /** 覆盖前固定的副作用工作。 */
  const beforeWrite = slice(local)

  local.set(7)
  flush()
  expect(val(local)).toBe(7)
  request.resolve(4)
  expect(await beforeWrite).toBe(4)
  expect(await slice(local)).toBe(7)
})

test('两个实例通过自身 set 写入，分别返回本实例且互不影响', () => {
  const a = createState(0)
  const b = createState(0)

  expect(a.set(1)).toBe(a)
  expect([val(a), val(b)]).toEqual([1, 0])
  expect(b.set(2)).toBe(b)
  expect([val(a), val(b)]).toEqual([1, 2])
})

test('State 实例提供稳定的 accessor，取出时保持惰性，传给原生读取端仍跟踪更新', async () => {
  let calls = 0
  const values: number[] = []
  const scope = createRoot(dispose => {
    const count = createState(() => ++calls)
    expect(isState(count)).toBe(true)
    const read = count.accessor
    expect(count.accessor).toBe(read)
    expect(calls).toBe(0)
    createRenderEffect(read, value => {
      values.push(value)
    })
    return { count, read, dispose }
  })
  try {
    flush()
    expect(values).toEqual([1])
    expect(scope.read()).toBe(val(scope.count))
    expect(calls).toBe(1)
    expect(scope.count.set(3)).toBe(scope.count)
    flush()
    expect(values).toEqual([1, 3])
    expect(scope.read()).toBe(3)
    expect(await scope.count).toBe(3)
    expect(state(scope.count)).toBe(scope.count)
  } finally {
    scope.dispose()
  }
})

for (const boundary of ['untrack', 'owner', 'nullOwner'] as const) {
  test(`初始来源的读取遵守${boundary}边界，不订阅其中的State`, () => {
    let calls = 0
    const scope = createRoot(dispose => {
      const owner = getOwner()
      const metadata = createState(1)
      const read = () => val(metadata)
      const derived = createState(() => {
        calls++
        if (boundary === 'untrack') untrack(read)
        else runWithOwner(boundary === 'owner' ? owner : null, read)
        return 3
      })
      return { metadata, derived, dispose }
    })
    try {
      expect(val(scope.derived)).toBe(3)
      scope.derived.set(9)
      scope.metadata.set(2)
      flush()
      expect(val(scope.derived)).toBe(9)
      expect(calls).toBe(1)
    } finally {
      scope.dispose()
    }
  })
}

test('直接接收上游State，读取值且独立写入，后续上游变化继续传入', () => {
  const scope = createRoot(dispose => {
    const outside = createState(false)
    return { outside, inside: createState(outside), dispose }
  })
  try {
    expectTypeOf(scope.inside).toEqualTypeOf<State<boolean>>()
    expect(isState(scope.inside)).toBe(true)
    expect(state(scope.inside)).toBe(scope.inside)
    expect(val(scope.inside)).toBe(false)
    scope.inside.set(true)
    flush()
    expect(val(scope.inside)).toBe(true)
    expect(val(scope.outside)).toBe(false)
    scope.outside.set(true)
    flush()
    scope.outside.set(false)
    flush()
    expect(val(scope.inside)).toBe(false)
  } finally {
    scope.dispose()
  }
})

test('首次读取前已被覆盖的初始化函数不为探查依赖而执行', async () => {
  let calls = 0
  const a = createState(1)
  const b = createState(() => {
    calls++
    return val(a) * 2
  })
  const c = createState(() => val(b) + 1)

  a.set(2)
  flush()
  expect(calls).toBe(0)

  b.set(10)
  flush()
  expect(await slice(c)).toBe(11)
  expect(calls).toBe(0)

  a.set(3)
  flush()
  expect(val(c)).toBe(11)
  expect(calls).toBe(0)
})

test('已知依赖在未读取时也传递更新，消费时才执行派生', () => {
  let mapped = 0
  const scope = createRoot(dispose => {
    const input = createState(1)
    const parent = state(input, value => {
      mapped++
      return value % 2
    })
    return { input, local: createState(parent), dispose }
  })
  try {
    scope.local.set(9)
    flush()
    scope.input.set(3)
    flush()
    expect(mapped).toBe(0)
    expect(val(scope.local)).toBe(1)
    expect(mapped).toBe(1)
  } finally {
    scope.dispose()
  }
})

test('下游和上游共享同一次更新的结果，不重复计算', async () => {
  /** 上游待办产生的对象，用引用验证共享结果。 */
  const result = { count: 2 }

  /** 同一项业务更新只成功执行一次。 */
  const update = vi.fn(() => result)

  /** 两个下游都尚未读取的共享来源。 */
  const input = createState({ count: 1 })

  /** 第一个实际消费的下游。 */
  const left = createState(input)

  /** 稍后读取同一份结果的下游。 */
  const right = createState(input)

  input.set(update)
  flush()
  expect(update).not.toHaveBeenCalled()
  expect(val(left)).toBe(result)
  expect(val(right)).toBe(result)
  expect(val(input)).toBe(result)
  expect(await slice(right)).toBe(result)
  expect(update).toHaveBeenCalledTimes(1)
})

test('构造已收集的依赖直接登记待办，读取时执行 sideEffect 且 compute 不重跑', () => {
  /** 固定依赖来源。 */
  const input = createState(1)

  /** 构造计算只执行一次。 */
  const compute = vi.fn(() => val(input))

  /** 读取阶段使用固定构造结果。 */
  const sideEffect = vi.fn((s: number) => s * 2)

  /** 尚未首次读取的节点。 */
  const node = createState(compute, sideEffect)
  expect(compute).toHaveBeenCalledTimes(1)
  node.set(9)
  input.set(3)
  flush()
  expect(sideEffect).not.toHaveBeenCalled()
  expect(val(node)).toBe(2)
  expect(sideEffect).toHaveBeenCalledTimes(1)
  expect(compute).toHaveBeenCalledTimes(1)
  input.set(4)
  flush()
  expect(sideEffect).toHaveBeenCalledTimes(1)
  expect(val(node)).toBe(2)
  expect(sideEffect).toHaveBeenCalledTimes(2)
  expect(compute).toHaveBeenCalledTimes(1)
})

test('构造计算间接消费 State，后续依赖变化仍只在读取时计算', () => {
  /** 被构造计算读取的固定依赖。 */
  const input = createState(1)

  /** 只执行一次的构造计算。 */
  const compute = vi.fn(() => val(input))

  /** 等到实际消费才执行的读取计算。 */
  const sideEffect = vi.fn((s: number) => s * 2)

  /** 由另一个节点间接消费的节点。 */
  const node = createState(compute, sideEffect)

  /** 构造时取得 node 的一次结果。 */
  const snapshot = createState(s => s, { compute: () => node })
  expect(val(snapshot)).toBe(2)
  expect(sideEffect).toHaveBeenCalledTimes(1)
  input.set(3)
  flush()
  expect(sideEffect).toHaveBeenCalledTimes(1)
  expect(val(node)).toBe(2)
  expect(sideEffect).toHaveBeenCalledTimes(2)
  expect(compute).toHaveBeenCalledTimes(1)
})

test.each([
  { writes: ['本地写9', '提交', 2], expected: 2 },
  { writes: [2, '提交', '本地写9'], expected: 9 },
  { writes: [2, '提交', '本地写9', '提交', 3], expected: 3 },
  { writes: ['本地写9', 2], expected: 2 },
  { writes: [2, '本地写9'], expected: 9, nativeExpected: 2 },
] as const)(
  '上游与本地绝对覆盖按写入顺序生效，并保留原生对照：$writes',
  ({ writes, expected, ...scenario }) => {
    const scope = createRoot(dispose => {
      const upstream = createState(1)
      const [nativeUpstream, setNativeUpstream] = createSignal(1)
      const [nativeLocal, setNativeLocal] = createSignal(() => nativeUpstream())
      return {
        upstream,
        local: createState(upstream),
        nativeLocal,
        setNativeLocal,
        setNativeUpstream,
        dispose,
      }
    })
    try {
      expect([val(scope.local), scope.nativeLocal()]).toEqual([1, 1])
      for (const write of writes) {
        if (write === '提交') flush()
        else if (write === '本地写9') {
          scope.local.set(9)
          scope.setNativeLocal(9)
        } else {
          scope.upstream.set(write)
          scope.setNativeUpstream(write)
        }
      }
      flush()
      expect(val(scope.local)).toBe(expected)
      expect(scope.nativeLocal()).toBe(
        'nativeExpected' in scenario ? scenario.nativeExpected : expected,
      )
    } finally {
      scope.dispose()
    }
  },
)

test.each([
  { name: '默认等值', options: { equals: undefined }, next: 1, expected: 9 },
  {
    name: '自定义等值',
    options: { equals: (a: number, b: number) => a % 10 === b % 10 },
    next: 11,
    expected: 9,
  },
  { name: '禁用等值', options: { equals: false }, next: 1, expected: 1 },
] as const)(
  '$name 时，只有上游发布的更新才撤销本地覆盖',
  ({ options, next, expected }) => {
    const scope = createRoot(dispose => {
      const upstream = createState<number>(1, options)
      return { upstream, local: createState(upstream), dispose }
    })
    try {
      expect(val(scope.local)).toBe(1)
      scope.local.set(9)
      flush()
      expect(val(scope.local)).toBe(9)
      scope.upstream.set(next)
      flush()
      expect(val(scope.local)).toBe(expected)
      scope.upstream.set(2)
      flush()
      expect(val(scope.local)).toBe(2)
    } finally {
      scope.dispose()
    }
  },
)

test('相对更新只取一次外部信号，外部变化不会再通知 State 的观察者', () => {
  const values: number[] = []
  let updates = 0
  const scope = createRoot(dispose => {
    const [increment, setIncrement] = createSignal(2)
    const state = createState(1, { equals: false })
    createEffect(state, value => {
      values.push(value)
    })
    return { state, increment, setIncrement, dispose }
  })
  try {
    flush()
    scope.state.set(value => {
      updates++
      return value + scope.increment()
    })
    flush()
    expect(values).toEqual([1, 3])
    scope.setIncrement(4)
    flush()
    expect(updates).toBe(1)
    expect(values).toEqual([1, 3])
  } finally {
    scope.dispose()
  }
})

test('相对更新里的业务 val 只读取一次，不成为节点的隐式来源', () => {
  let calls = 0
  const scope = createRoot(dispose => {
    const business = createState(2)
    const node = createState(1)
    return { business, node, dispose }
  })
  try {
    scope.node.set(value => {
      calls++
      return value + val(scope.business)
    })
    flush()
    expect(calls).toBe(0)
    expect(val(scope.node)).toBe(3)
    expect(calls).toBe(1)
    scope.business.set(20)
    flush()
    expect(calls).toBe(1)
    expect(val(scope.node)).toBe(3)
    expect(calls).toBe(1)
  } finally {
    scope.dispose()
  }
})

test('同一更新函数登记两项待办分别执行一次，重复读取复用结果', async () => {
  const node = createState(1)
  let calls = 0
  const update = (value: number) => {
    calls++
    return value + 1
  }
  node.set(update).set(update)
  expect(calls).toBe(0)
  expect(val(node)).toBe(3)
  expect(val(node)).toBe(3)
  expect(await slice(node)).toBe(3)
  expect(await slice(node)).toBe(3)
  expect(calls).toBe(2)
})

test('订阅只接收本地 set 的惰性读端，上游变化和异步完成不额外派发', async () => {
  /** 建立真实的上游依赖，检查通知范围。 */
  const scope = createRoot(dispose => {
    /** 只负责触发内部待办变化的来源。 */
    const upstream = createState(1)

    /** 被公开订阅的节点。 */
    const node = createState(() => val(upstream))

    return { upstream, node, dispose }
  })
  val(scope.node)

  /** 公开订阅收到的读取函数。 */
  const readers: (() => number | undefined)[] = []

  /** 相对更新执行次数。 */
  let calls = 0

  /** 订阅时不主动读取当前值。 */
  const subscription = scope.node.subscribe((read: () => number | undefined) => {
    readers.push(read)
  })
  try {
    readers.length = 0
    scope.upstream.set(2)
    flush()
    expect(readers).toHaveLength(0)
    scope.node.set(value => {
      calls++
      return value + 1
    })
    expect(readers.length).toBeGreaterThan(0)
    expect(readers.every(read => typeof read === 'function')).toBe(true)
    expect(calls).toBe(0)

    /** 本地异步写入仍只派发本次 set。 */
    const request = Promise.withResolvers<number>()

    scope.node.set(request.promise)
    expect(readers).toHaveLength(2)

    /** 原生异步完成继续交付结果，不新增本地写入通知。 */
    const selected = slice(scope.node)

    request.resolve(7)
    expect(await selected).toBe(7)
    flush()
    expect(readers).toHaveLength(2)
  } finally {
    subscription.unsubscribe()
    scope.dispose()
  }
})

test('多个订阅回调调用读取函数时共享同步推进结果，更新只执行一次', () => {
  const node = createState(1)
  const firstValues: (number | undefined)[] = []
  const secondValues: (number | undefined)[] = []
  let calls = 0
  const first = node.subscribe((read: () => number | undefined) => {
    firstValues.push(read(), read())
  })
  const second = node.subscribe((read: () => number | undefined) => {
    secondValues.push(read(), read())
  })
  try {
    firstValues.length = 0
    secondValues.length = 0
    node.set(value => {
      calls++
      return value + 1
    })
    expect(firstValues).toEqual([2, 2])
    expect(secondValues).toEqual([2, 2])
    expect(val(node)).toBe(2)
    expect(calls).toBe(1)
  } finally {
    first.unsubscribe()
    second.unsubscribe()
  }
})

test('相对更新返回等待中的视图时，重试从未完成的步骤继续', async () => {
  const request = Promise.withResolvers<number>()
  const scope = createRoot(dispose => ({
    state: createState(1),
    waiting: state(request.promise),
    dispose,
  }))
  const steps: number[] = []
  try {
    scope.state.set(value => {
      steps.push(value)
      return value + 1
    })
    scope.state.set(value => {
      steps.push(value)
      return scope.waiting
    })
    scope.state.set(value => {
      steps.push(value)
      return value + 1
    })
    const settled = slice(scope.state)
    expect(steps).toEqual([])
    const reading = settled.then(value => value)
    expect(steps).toEqual([1, 2])
    request.resolve(10)
    expect(await reading).toBe(11)
    expect(steps).toEqual([1, 2, 10])
  } finally {
    scope.dispose()
  }
})

test('State及Source泛型直接作为来源，选项与相对更新使用内容值类型', () => {
  function build<T>(initialValue: Source<T>) {
    return createState(initialValue)
  }
  const scope = createRoot(dispose => {
    const outside = createState(2)
    const inside = createState<number>(
      state(outside, value => {
        return value * 2
      }),
      {
        /**
         * 验证比较器接收解包后的数值。
         * @param previous - 原完成值
         * @param next - 候选完成值
         * @returns 是否保留原值
         */
        equals(previous, next) {
          expectTypeOf(previous).toEqualTypeOf<number>()
          expectTypeOf(next).toEqualTypeOf<number>()
          return previous === next
        },
      },
    )
    return { outside, inside, forwarded: build(outside), dispose }
  })
  try {
    expectTypeOf(scope.inside).toEqualTypeOf<State<number>>()
    expectTypeOf(scope.forwarded).toEqualTypeOf<State<number>>()
    expect(val(scope.inside)).toBe(4)
    scope.inside.set(previous => {
      expectTypeOf(previous).toEqualTypeOf<number>()
      return previous + 1
    })
    flush()
    expect(val(scope.inside)).toBe(5)
    expect(val(scope.outside)).toBe(2)
    scope.outside.set(3)
    flush()
    expect(val(scope.inside)).toBe(6)
    expect(val(scope.forwarded)).toBe(3)
  } finally {
    scope.dispose()
  }
})

test('计算来源可直接返回State，选择变化后跟随新来源并停止响应旧来源', () => {
  const scope = createRoot(dispose => {
    const chooseFirst = createState(true)
    const first = createState(1)
    const second = createState(2)
    const selected = createState(() => (val(chooseFirst) ? first : second))
    return { chooseFirst, first, second, selected, dispose }
  })
  try {
    expectTypeOf(scope.selected).toEqualTypeOf<State<number>>()
    expectTypeOf(val(scope.selected)).toEqualTypeOf<number>()
    expect(val(scope.selected)).toBe(1)
    scope.first.set(3)
    flush()
    expect(val(scope.selected)).toBe(3)
    scope.chooseFirst.set(false)
    flush()
    expect(val(scope.selected)).toBe(2)
    scope.first.set(9)
    flush()
    expect(val(scope.selected)).toBe(2)
    scope.second.set(4)
    flush()
    expect(val(scope.selected)).toBe(4)
  } finally {
    scope.dispose()
  }
})

test('Promise对象携带State来源，映射接回后持续跟随其更新', async () => {
  const deferred = Promise.withResolvers<{ count: State<number> }>()
  const scope = createRoot(dispose => {
    const outside = createState(3)
    /** 异步来源只接入一次，再由读取函数选取字段。 */
    const input = state(deferred.promise)
    return {
      outside,
      inside: createState(() => val(input).count),
      dispose,
    }
  })
  try {
    expectTypeOf(scope.inside).toEqualTypeOf<State<number>>()
    deferred.resolve({ count: scope.outside })
    expect(await resolve(scope.inside.accessor)).toBe(3)
    scope.outside.set(7)
    flush()
    expect(val(scope.inside)).toBe(7)
    scope.inside.set(previous => previous + 1)
    await until(() => val(scope.inside) === 8)
    expect(val(scope.outside)).toBe(7)
  } finally {
    scope.dispose()
  }
})

test.each(['直接来源', '计算来源'] as const)(
  '上游异步拒绝时，%s的后续读取传播同一错误',
  async kind => {
    const request = Promise.withResolvers<number>()
    const scope = createRoot(dispose => {
      const upstream = createState(request.promise)
      const local =
        kind === '直接来源'
          ? createState(upstream)
          : createState(() => val(upstream) + 1)
      return { local, dispose }
    })
    try {
      const error = new Error('上游请求失败')
      const first = slice(scope.local)
      const waiting = expect(first).rejects.toBe(error)
      expect(() => val(scope.local)).toThrow(NotReadyError)
      const rejected = expect(request.promise).rejects.toBe(error)
      request.reject(error)
      await rejected
      await waiting
      await expect(slice(scope.local)).rejects.toBe(error)
      expect(() => val(scope.local)).toThrow('上游请求失败')
    } finally {
      scope.dispose()
    }
  },
)

test('异步来源尚未完成时，相对更新等待State中的内容值', async () => {
  const deferred = Promise.withResolvers<State<number>>()
  const scope = createRoot(dispose => ({
    inside: createState(deferred.promise),
    dispose,
  }))
  try {
    scope.inside.set(previous => {
      expectTypeOf(previous).toEqualTypeOf<number>()
      expect(previous).toBe(4)
      return previous + 1
    })
    deferred.resolve(createState(4))
    expect(await resolve(scope.inside.accessor)).toBe(5)
  } finally {
    scope.dispose()
  }
})

test('Promise中的State仍在等待时，相对更新等待最终内容值', async () => {
  const deferred = Promise.withResolvers<number>()
  const scope = createRoot(dispose => {
    const outside = createState(deferred.promise)
    return { inside: createState(Promise.resolve(outside)), dispose }
  })
  try {
    scope.inside.set(previous => previous + 1)
    await Promise.resolve()
    await Promise.resolve()
    deferred.resolve(5)
    expect(await resolve(scope.inside.accessor)).toBe(6)
  } finally {
    scope.dispose()
  }
})

test('后续赋值也接受State来源，直接读取内容并跟随该来源更新', () => {
  const scope = createRoot(dispose => ({
    outside: createState(2),
    inside: createState(0),
    dispose,
  }))
  try {
    scope.inside.set(scope.outside)
    flush()
    expect(val(scope.inside)).toBe(2)
    scope.outside.set(4)
    flush()
    expect(val(scope.inside)).toBe(4)
    scope.inside.set(previous => previous + 1)
    flush()
    expect(val(scope.inside)).toBe(5)
    expect(val(scope.outside)).toBe(4)
  } finally {
    scope.dispose()
  }
})

test('无依赖初始化只在首次读取时执行一次，函数值保持身份，写入随 Solid 提交', () => {
  let initialized = 0
  const fn = () => 7
  const value = createState(() => {
    initialized += 1
    return fn
  })
  expect(initialized).toBe(0)
  expect(val(value)).toBe(fn)
  expect(initialized).toBe(1)
  const next = () => 9
  value.set(() => next)
  flush()
  expect(val(value)).toBe(next)
  expect(initialized).toBe(1)
  const number = createState(1)
  number.set(previous => previous + 1)
  flush()
  expect(val(number)).toBe(2)
})

test('首次消费按顺序计算更新与派生，失效后等到下次读取再求值', () => {
  const calls: string[] = []
  const scope = createRoot(dispose => {
    const initialCount = createState(2)
    const count = createState(() => {
      calls.push('初值')
      return val(initialCount)
    })
    const view = createState(() => {
      const value = val(count)
      calls.push('派生')
      return { value }
    })
    return { initialCount, count, view, dispose }
  })
  try {
    scope.count.set(value => {
      calls.push('加一')
      return value + 1
    })
    scope.count.set(value => {
      calls.push('翻倍')
      return value * 2
    })
    expect(calls).toEqual([])
    const first = val(scope.view)
    expect(first).toEqual({ value: 6 })
    expect(calls).toEqual(['初值', '加一', '翻倍', '派生'])
    expect(val(scope.view)).toBe(first)
    flush()
    expect(val(scope.view)).toBe(first)
    calls.length = 0
    scope.initialCount.set(7)
    expect(calls).toEqual([])
    const next = val(scope.view)
    expect(next).toEqual({ value: 7 })
    expect(calls).toEqual(['初值', '派生'])
    flush()
    expect(val(scope.view)).toBe(next)
    expect(calls).toEqual(['初值', '派生'])
  } finally {
    scope.dispose()
  }
})

test('直接写入丢弃尚未消费的相对更新', () => {
  const state = createState(1)
  let discarded = 0
  state.set(previous => {
    discarded++
    return previous + 1
  })
  state.set(5)
  flush()
  expect(val(state)).toBe(5)
  expect(discarded).toBe(0)
})

test.each([
  { name: '保留原生等值判断', options: {}, afterEqualInput: 9 },
  { name: '禁用原生等值判断', options: { equals: false }, afterEqualInput: 10 },
] as const)(
  '$name 时，计算来源只随原生信号提交的变化覆盖本地结果',
  ({ options, afterEqualInput }) => {
    const { state, setSignalValue, dispose } = createRoot(dispose => {
      const [signalValue, setSignalValue] = createSignal<number>(1, options)
      return { state: createState(() => signalValue() * 2), setSignalValue, dispose }
    })
    try {
      state.set(value => value + 1)
      state.set(value => value + 1)
      flush()
      expect(val(state)).toBe(4)
      setSignalValue(5)
      flush()
      expect(val(state)).toBe(10)
      state.set(9)
      flush()
      setSignalValue(5)
      flush()
      expect(val(state)).toBe(afterEqualInput)
    } finally {
      dispose()
    }
  },
)

test('State 以完成类型声明，初始与后续异步输入不要求业务解包', async () => {
  const initial = Promise.withResolvers<number>()
  const next = Promise.withResolvers<number>()
  const scope = createRoot(dispose => ({
    state: createState(initial.promise),
    dispose,
  }))
  try {
    expectTypeOf(scope.state).toEqualTypeOf<State<number>>()
    const received: number[] = []
    scope.state.set(value => {
      received.push(value)
      return value + 1
    })
    scope.state.set(value => {
      received.push(value)
      return value * 2
    })
    expect(received).toEqual([])
    initial.resolve(2)
    expect(await resolve(scope.state.accessor)).toBe(6)
    expect(received).toEqual([2, 3])
    expect(scope.state.set(next.promise)).toBe(scope.state)
    scope.state.set(value => Promise.resolve(value * 2))
    scope.state.set(value => value + 1)
    const settled = until(() => val(scope.state) === 11)
    next.resolve(5)
    await settled
    expect(val(scope.state)).toBe(11)
  } finally {
    scope.dispose()
  }
})

test('直接写入可取代已启动的异步更新及其后续待办', async () => {
  const update = Promise.withResolvers<number>()
  const { state, dispose } = createRoot(dispose => ({
    state: createState(0),
    dispose,
  }))
  let starts = 0
  try {
    state.set(() => {
      starts++
      return update.promise
    })
    state.set(value => value + 1)
    const settled = slice(state)
    expect(starts).toBe(0)
    const reading = settled.then(value => value)
    expect(starts).toBe(1)
    state.set(20)
    flush()
    expect(val(state)).toBe(20)
    update.resolve(5)
    expect(await reading).toBe(6)
    await update.promise
    flush()
    expect(val(state)).toBe(20)
    expect(starts).toBe(1)
  } finally {
    dispose()
  }
})

test('相对更新的异步拒绝传给消费者，直接写入后恢复', async () => {
  const update = Promise.withResolvers<number>()
  const { state, dispose } = createRoot(dispose => ({
    state: createState(1),
    dispose,
  }))
  try {
    state.set(() => update.promise)
    flush()
    const error = new Error('更新失败')
    expect(val(state)).toBe(1)
    const current = slice(state)
    const failed = expect(current).rejects.toBe(error)
    const rejection = expect(update.promise).rejects.toBe(error)
    update.reject(error)
    await rejection
    flush()
    expect(() => val(state)).toThrow('更新失败')
    await failed
    await expect(slice(state)).rejects.toBe(error)
    state.set(3)
    flush()
    expect(val(state)).toBe(3)
  } finally {
    dispose()
  }
})

test('显式 Promise 泛型的读取、更新及选项均使用完成类型', async () => {
  const deferred = Promise.withResolvers<number>()
  const received: number[] = []
  const comparisons: number[][] = []
  const scope = createRoot(dispose => ({
    state: createState<Promise<number>>(deferred.promise, {
      /**
       * 记录异步值完成后的比较顺序。
       * @param previous - 上次完成值
       * @param next - 本次完成值
       * @returns 两次结果是否相等
       */
      equals(previous, next) {
        expectTypeOf(previous).toEqualTypeOf<number>()
        expectTypeOf(next).toEqualTypeOf<number>()
        comparisons.push([previous, next])
        return previous === next
      },
    }),
    dispose,
  }))
  try {
    expectTypeOf(scope.state).toEqualTypeOf<State<number>>()
    expect(() => val(scope.state)).toThrow(NotReadyError)
    scope.state.set(previous => {
      expectTypeOf(previous).toEqualTypeOf<number>()
      received.push(previous)
      return previous + 1
    })
    deferred.resolve(5)
    await until(() => val(scope.state) === 6)
    expect(val(scope.state)).toBe(6)
    expect(received).toEqual([5])
    scope.state.set(8)
    await until(() => val(scope.state) === 8)
    expect(val(scope.state)).toBe(8)
    scope.state.set(Promise.resolve(9))
    await until(() => val(scope.state) === 9)
    expect(comparisons).toContainEqual([8, 9])
    expect(comparisons.flat().every(value => typeof value === 'number')).toBe(
      true,
    )
  } finally {
    scope.dispose()
  }
})

test('后续异步写入等待时，直接读取保留上次完成值', async () => {
  const next = Promise.withResolvers<number>()
  const { state, dispose } = createRoot(dispose => ({
    state: createState<number>(7),
    dispose,
  }))
  try {
    expect(val(state)).toBe(7)
    state.set(next.promise)
    flush()
    expect(val(state)).toBe(7)
    next.resolve(9)
    await until(() => val(state) === 9)
    expect(val(state)).toBe(9)
  } finally {
    dispose()
  }
})

test('PromiseLike 与嵌套 Promise 泛型读取原生展开后的结果', async () => {
  const promise = Promise.resolve(7)
  const thenable: PromiseLike<number> = { then: promise.then.bind(promise) }
  const nested = new Promise<PromiseLike<number>>(resolve => resolve(thenable))
  const scope = createRoot(dispose => ({
    thenable: createState<PromiseLike<number>>(thenable),
    nested: createState<Promise<PromiseLike<number>>>(nested),
    computed: createState<Promise<number>>(() => Promise.resolve(9)),
    dispose,
  }))
  try {
    expectTypeOf(scope.thenable).toEqualTypeOf<State<number>>()
    expectTypeOf(scope.nested).toEqualTypeOf<State<number>>()
    expectTypeOf(scope.computed).toEqualTypeOf<State<number>>()
    expect(thenable).not.toBeInstanceOf(Promise)
    await Promise.all([
      resolve(scope.thenable.accessor),
      resolve(scope.nested.accessor),
      resolve(scope.computed.accessor),
    ])
    expect(val(scope.thenable)).toBe(7)
    expect(val(scope.nested)).toBe(7)
    expect(val(scope.computed)).toBe(9)
  } finally {
    scope.dispose()
  }
})

test('同值普通写入只在空闲时跳过，仍能撤销待办和等待中的更新', async () => {
  /** 原生观察者实际读取节点的次数。 */
  let reads = 0

  /** 尚未读取的相对更新次数。 */
  let updates = 0

  /** 公开订阅接收的读取函数。 */
  const readers: Array<() => number> = []

  /** 观察完成值，验证真正空闲时不产生多余响应。 */
  const scope = createRoot(dispose => {
    /** 已有稳定完成值的节点。 */
    const node = createState(1)

    createRenderEffect(() => {
      reads++
      return val(node)
    }, () => {})
    return { node, dispose }
  })

  /** 本地写入是否被接受由公开订阅观察。 */
  const subscription = scope.node.subscribe(read => readers.push(read))

  try {
    flush()

    /** 空闲观察已完成的读取次数。 */
    const idleReads = reads

    scope.node.set(1)
    flush()
    expect(readers).toHaveLength(0)
    expect(reads).toBe(idleReads)
    scope.node.set(value => {
      updates++
      return value + 1
    })
    scope.node.set(1)
    flush()
    expect(updates).toBe(0)
    expect(val(scope.node)).toBe(1)
    expect(readers).toHaveLength(2)

    /** 即将被同值覆盖的异步写入。 */
    const request = Promise.withResolvers<number>()

    scope.node.set(request.promise)

    /** 覆盖不取消已经交出的异步切片。 */
    const selected = slice(scope.node)

    scope.node.set(1)
    expect(readers).toHaveLength(4)
    expect(val(scope.node)).toBe(1)
    request.resolve(7)
    expect(await selected).toBe(7)
    flush()
    expect(val(scope.node)).toBe(1)
  } finally {
    subscription.unsubscribe()
    scope.dispose()
  }
})

test('禁用等值判断时，同值写入仍通知 Effect', () => {
  const values: number[] = []
  const { state, dispose } = createRoot(dispose => {
    const state = createState(1, { equals: false })
    createEffect(state, value => {
      values.push(value)
    })
    return { state, dispose }
  })
  /** 此时写入相同值也会通知本地订阅者。 */
  let notifications = 0

  /** 显式订阅与原有 Effect 同时观察这次写入。 */
  const subscription = state.subscribe(() => { notifications++ })

  try {
    flush()
    state.set(1)
    flush()
    expect(values).toEqual([1, 1])
    expect(notifications).toBe(1)
  } finally {
    subscription.unsubscribe()
    dispose()
  }
})

test('所属作用域内写入需要显式启用 ownedWrite', () => {
  const { blocked, writable, owner, dispose } = createRoot(dispose => ({
    blocked: createState(() => 1),
    writable: createState(() => 1, { ownedWrite: true }),
    owner: getOwner(),
    dispose,
  }))
  try {
    expect(() => runWithOwner(owner, () => blocked.set(7))).toThrow()
    runWithOwner(owner, () => writable.set(7))
    flush()
    expect(val(blocked)).toBe(1)
    expect(val(writable)).toBe(7)
  } finally {
    dispose()
  }
})

test('相同派生值不重复触发消费者动作，作用域退出后停止通知', () => {
  const number = createState(1)
  const actions: number[] = []
  const dispose = createRoot(dispose => {
    const parity = state(number, value => {
      return value % 2
    })
    createEffect(parity, value => {
      actions.push(value)
    })
    return dispose
  })
  flush()
  expect(actions).toEqual([1])
  number.set(3)
  flush()
  expect(actions).toEqual([1])
  number.set(4)
  flush()
  expect(actions).toEqual([1, 0])
  dispose()
  number.set(5)
  flush()
  expect(actions).toEqual([1, 0])
})

test('泛型转发与混合来源统一声明完成类型', async () => {
  function build<T>(initialValue: T) {
    return createState(initialValue)
  }
  const scope = createRoot(dispose => ({
    generic: build(Promise.resolve(3)),
    mixed: createState<number | Promise<number>>(Promise.resolve(4)),
    dispose,
  }))
  try {
    expectTypeOf(scope.generic).toEqualTypeOf<State<number>>()
    expectTypeOf(scope.mixed).toEqualTypeOf<State<number>>()
    await Promise.all([resolve(scope.generic.accessor), resolve(scope.mixed.accessor)])
    expect(val(scope.generic)).toBe(3)
    expect(val(scope.mixed)).toBe(4)
  } finally {
    scope.dispose()
  }
})

test('thenable 直接交付的嵌套 Promise 在读取与连续更新前完成展开', async () => {
  const inner = Promise.withResolvers<number>()
  const thenable: PromiseLike<Promise<number>> = {
    then(onfulfilled) {
      if (!onfulfilled) return Promise.reject(new Error('测试来源需要完成回调'))
      return Promise.resolve(onfulfilled(inner.promise))
    },
  }
  const scope = createRoot(dispose => ({
    state: createState(thenable),
    dispose,
  }))
  try {
    expectTypeOf(scope.state).toEqualTypeOf<State<number>>()
    inner.resolve(5)
    await resolve(scope.state.accessor)
    expect(val(scope.state)).toBe(5)
    scope.state.set(Promise.resolve(thenable))
    scope.state.set(previous => {
      expectTypeOf(previous).toEqualTypeOf<number>()
      expect(previous).toBe(5)
      return previous + 1
    })
    await until(() => val(scope.state) === 6)
    expect(val(scope.state)).toBe(6)
  } finally {
    scope.dispose()
  }
})

test('异步映射直接读取完成值，后续映射只接收完成结果', async () => {
  const deferred = Promise.withResolvers<number>()
  const scope = createRoot(dispose => {
    const mapperInput = createState(1)
    const mapped = state(() => {
      val(mapperInput)
      return deferred.promise
    })
    return { mapped, chained: state(mapped, value => {
      return value * 2
    }), dispose }
  })
  try {
    const readMapped = () => val(scope.mapped)
    expectTypeOf(readMapped).returns.toEqualTypeOf<number>()
    deferred.resolve(5)
    await slice(scope.chained)
    expect(readMapped()).toBe(5)
    expect(val(scope.chained)).toBe(10)
  } finally {
    scope.dispose()
  }
})

test('映射函数值保持身份，返回 State 随换源退订旧来源', () => {
  const fn = () => 7
  let runs = 0
  const scope = createRoot(dispose => {
    const chooseFirst = createState(true)
    const first = createState(1)
    const second = createState(2)
    const selected = state(chooseFirst, enabled => {
      runs += 1
      return enabled ? first : second
    })
    return {
      chooseFirst,
      first,
      second,
      selected,
      functionValue: state(() => {
        val(first)
        return fn
      }),
      dispose,
    }
  })
  try {
    expect(val(scope.functionValue)).toBe(fn)
    expect(val(scope.selected)).toBe(1)
    scope.chooseFirst.set(false)
    flush()
    expect(val(scope.selected)).toBe(2)
    const switchedRuns = runs
    scope.first.set(9)
    flush()
    expect(val(scope.selected)).toBe(2)
    expect(runs).toBe(switchedRuns)
    scope.second.set(3)
    flush()
    expect(val(scope.selected)).toBe(3)
    expect(val(state(scope.selected, value => value * 2))).toBe(6)
  } finally {
    scope.dispose()
  }
})

test('映射 thenable 的嵌套 Promise 直接读取为完成值', async () => {
  const inner = Promise.withResolvers<number>()
  const thenable: PromiseLike<Promise<number>> = {
    then(onfulfilled) {
      if (!onfulfilled) return Promise.reject(new Error('测试来源需要完成回调'))
      return Promise.resolve(onfulfilled(inner.promise))
    },
  }
  const scope = createRoot(dispose => ({
    view: state(() => thenable),
    dispose,
  }))
  try {
    const read = () => val(scope.view)
    expectTypeOf(read).returns.toEqualTypeOf<number>()
    inner.resolve(8)
    await slice(scope.view)
    expect(read()).toBe(8)
  } finally {
    scope.dispose()
  }
})

test.each(['完成', '拒绝'])(
  '异步映射忽略过期%s，当前错误由读取传播',
  async outcome => {
    const stale = Promise.withResolvers<number>()
    const current = Promise.withResolvers<number>()
    const failure = Promise.withResolvers<number>()
    const error = new Error('当前映射失败')
    const scope = createRoot(dispose => {
      const selectedIndex = createState(0)
      const view = state(selectedIndex, index => {
        return index === 0 ? stale.promise : index === 1 ? current.promise : failure.promise
      })
      return { selectedIndex, view, dispose }
    })
    const read = () => val(scope.view)
    try {
      expect(read).toThrow(NotReadyError)
      scope.selectedIndex.set(1)
      flush()
      current.resolve(6)
      await slice(scope.view)
      expect(read()).toBe(6)
      if (outcome === '完成') stale.resolve(99)
      else stale.reject(new Error('过期映射失败'))
      await Promise.resolve()
      flush()
      expect(read()).toBe(6)
      scope.selectedIndex.set(2)
      flush()
      const settled = slice(scope.view)
      failure.reject(error)
      await expect(settled).rejects.toBe(error)
      expect(read).toThrow('当前映射失败')
    } finally {
      scope.dispose()
    }
  },
)

test('异步映射的作用域释放后停止跟随来源与迟到结果', async () => {
  const deferred = Promise.withResolvers<number>()
  const version = createState(0)
  const actions: number[] = []
  let runs = 0
  const dispose = createRoot(dispose => {
    const view = state(() => {
      val(version)
      runs += 1
      return deferred.promise
    })
    createEffect(view, value => {
      actions.push(value)
    })
    return dispose
  })
  flush()
  const beforeDispose = runs
  dispose()
  deferred.resolve(9)
  version.set(1)
  await Promise.resolve()
  flush()
  expect(runs).toBe(beforeDispose)
  expect(actions).toEqual([])
})

test('已知上游更新覆盖下游旧待办，读取时共享上游产物并消费后缀', () => {
  const calls: string[] = []
  let received: { n: number } | undefined
  const { upper, lower, dispose } = createRoot(dispose => {
    const upper = createState({ n: 1 })
    return { upper, lower: createState(upper), dispose }
  })
  try {
    lower.set({ n: 99 })
    lower.set(value => {
      calls.push('下游旧更新')
      return { n: value.n + 100 }
    })
    upper.set(value => {
      calls.push('上游加一')
      return { n: value.n + 1 }
    })
    upper.set(value => {
      calls.push('上游翻倍')
      return { n: value.n * 2 }
    })
    flush()
    lower.set(value => {
      calls.push('下游加十')
      received = value
      return { n: value.n + 10 }
    })
    flush()
    expect(calls).toEqual([])

    const result = val(lower)
    expect(result).toEqual({ n: 14 })
    const original = val(upper)
    expect(original).toEqual({ n: 4 })
    expect(received).toBe(original)
    expect(val(lower)).toBe(result)
    expect(val(upper)).toBe(original)
    expect(calls).toEqual(['上游加一', '上游翻倍', '下游加十'])
  } finally {
    dispose()
  }
})

test('中间值相同仍按上游提交覆盖下游待办，只消费后续相对更新', () => {
  const calls: string[] = []
  const { input, upper, lower, dispose } = createRoot(dispose => {
    const input = createState(1)
    const upper = state(input, value => {
      calls.push('中间映射')
      return value % 2
    })
    return { input, upper, lower: createState(upper), dispose }
  })
  try {
    expect(val(lower)).toBe(1)
    expect(calls).toEqual(['中间映射'])
    calls.length = 0

    lower.set(value => {
      calls.push('下游旧更新')
      return value + 100
    })
    input.set(3)
    flush()
    lower.set(value => {
      calls.push('下游加十')
      return value + 10
    })
    flush()
    expect(calls).toEqual([])

    expect(val(lower)).toBe(11)
    expect(val(upper)).toBe(1)
    expect(val(lower)).toBe(11)
    expect(calls).toEqual(['中间映射', '下游加十'])
  } finally {
    dispose()
  }
})

test('原生信号更新只登记函数待办，读时才计算并复用成功对象', () => {
  let calls = 0
  const scope = createRoot(dispose => {
    const [input, setInput] = createSignal(1)
    const node = createState(() => {
      calls++
      return { n: input() * 2 }
    })
    return { node, setInput, dispose }
  })
  try {
    expect(calls).toBe(0)
    const first = val(scope.node)
    expect(first).toEqual({ n: 2 })
    expect(calls).toBe(1)
    scope.setInput(2)
    scope.setInput(3)
    flush()
    expect(calls).toBe(1)
    const second = val(scope.node)
    expect(second).toEqual({ n: 6 })
    expect(second).not.toBe(first)
    expect(val(scope.node)).toBe(second)
    expect(calls).toBe(2)
    const override = { n: 99 }
    scope.node.set(override)
    flush()
    expect(val(scope.node)).toBe(override)
    expect(calls).toBe(2)
    scope.setInput(4)
    flush()
    expect(calls).toBe(2)
    const third = val(scope.node)
    expect(third).toEqual({ n: 8 })
    expect(val(scope.node)).toBe(third)
    expect(calls).toBe(3)
  } finally {
    scope.dispose()
  }
})

test('本地值覆盖未读待办后，下次读取仍跟随上游 State 的新变化', () => {
  let calls = 0
  const scope = createRoot(dispose => {
    const input = createState(1)
    const node = createState(() => {
      calls++
      return { n: val(input) * 2 }
    })
    return { node, input, dispose }
  })
  try {
    expect(val(scope.node)).toEqual({ n: 2 })
    scope.input.set(2)
    flush()
    expect(calls).toBe(1)
    const override = { n: 77 }
    scope.node.set(override)
    flush()
    expect(val(scope.node)).toBe(override)
    expect(calls).toBe(1)
    scope.input.set(3)
    flush()
    expect(calls).toBe(1)
    expect(val(scope.node)).toEqual({ n: 6 })
    expect(calls).toBe(2)
  } finally {
    scope.dispose()
  }
})

test('上游 State 等待新值时，仍用最新的 Props 和当前完成值计算', async () => {
  const { offset, base, total, dispose } = createRoot(dispose => {
    const offset = createState(1)
    const base = createState(10)
    const props = mergeProps(() => ({ offset: val(offset) }))
    const total = createState(() => val(base) + props.offset)
    return { offset, base, total, dispose }
  })
  try {
    expect(val(total)).toBe(11)
    offset.set(3)
    flush()
    const request = Promise.withResolvers<number>()
    base.set(request.promise)
    flush()
    expect(val(total)).toBe(13)
    const complete = slice(total)
    request.resolve(20)
    expect(await complete).toBe(23)
  } finally {
    dispose()
  }
})

test('原生信号分支失效不计算，消费新分支后退出旧来源', () => {
  let calls = 0
  const scope = createRoot(dispose => {
    const [choose, setChoose] = createSignal(true)
    const [first, setFirst] = createSignal(1)
    const [second, setSecond] = createSignal(10)
    const node = createState(() => {
      calls++
      return { n: choose() ? first() : second() }
    })
    return { node, setChoose, setFirst, setSecond, dispose }
  })
  try {
    const first = val(scope.node)
    expect(first).toEqual({ n: 1 })
    expect(calls).toBe(1)
    scope.setChoose(false)
    scope.setFirst(2)
    flush()
    expect(calls).toBe(1)
    const second = val(scope.node)
    expect(second).toEqual({ n: 10 })
    expect(calls).toBe(2)
    scope.setFirst(3)
    flush()
    expect(val(scope.node)).toBe(second)
    expect(calls).toBe(2)
    scope.setSecond(11)
    flush()
    expect(calls).toBe(2)
    const third = val(scope.node)
    expect(third).toEqual({ n: 11 })
    expect(val(scope.node)).toBe(third)
    expect(calls).toBe(3)
  } finally {
    scope.dispose()
  }
})

test('来源工厂返回 State 后只跟随该节点，内部更新不重放成功工厂', () => {
  let calls = 0
  let inner!: State<number>
  const scope = createRoot(dispose => {
    const node = createState(() => {
      calls++
      inner = createState(1)
      return inner
    })
    return { node, dispose }
  })
  try {
    expect(val(scope.node)).toBe(1)
    expect(calls).toBe(1)
    inner.set(2)
    flush()
    expect(calls).toBe(1)
    expect(val(scope.node)).toBe(2)
    expect(calls).toBe(1)
    scope.node.set(9)
    flush()
    expect(val(scope.node)).toBe(9)
    expect(calls).toBe(1)
    inner.set(3)
    flush()
    expect(calls).toBe(1)
    expect(val(scope.node)).toBe(3)
    expect(calls).toBe(1)
  } finally {
    scope.dispose()
  }
})

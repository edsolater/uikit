import { NotReadyError, createEffect, createMemo, createRoot, createSignal, flush, resolve, until } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { slice } from './slice'
import { val } from './val'
import type { Source } from '../source'
import type { State } from '../index'
import { createState } from './createState'
import { isState } from '../core'
import { state } from './state'

test('state 将来源转成可写节点，并保留已有节点的身份和类型', () => {
  const existing = Object.assign(createState(1), { label: '数量' })
  expect(state(existing)).toBe(existing)
  expect(state(existing, {})).toBe(existing)
  expectTypeOf(state(existing)).toEqualTypeOf<typeof existing>()
  const count = state(2)
  expect(val(count)).toBe(2)
  count.set(3)
  flush()
  expect(val(count)).toBe(3)
  const format = (n: number) => String(n)
  expect(val(state(() => format))).toBe(format)
})

test('同一包装在普通值和共享来源间切换，写入只影响当前目标', () => {
  const scope = createRoot(dispose => {
    const shared = createState(5)
    const [useShared, select] = createSignal(false)
    const read = vi.fn(() => useShared() ? shared : 1)
    const node = state(read, { writeThrough: true })
    return { dispose, shared, select, read, node }
  })
  const { shared, select, read, node } = scope
  try {
    expect(read).not.toHaveBeenCalled()
    expect(val(node)).toBe(1)
    node.set(2)
    expect(val(node)).toBe(2)
    select(true)
    flush()
    expect(val(node)).toBe(5)
    expect(node.set(6)).toBe(node)
    expect(val(shared)).toBe(6)
    select(false)
    flush()
    node.set(3)
    expect(val(node)).toBe(3)
    expect(val(shared)).toBe(6)
  } finally { scope.dispose() }
})

test('函数来源按一次调用的结果推断可写值', () => {
  expectTypeOf(state(() => 3)).toEqualTypeOf<State<number>>()
  expectTypeOf(state<() => number>(() => 3)).toEqualTypeOf<State<number>>()
  expectTypeOf(state(() => 3 as const)).toEqualTypeOf<State<3>>()
  expectTypeOf(state(() => null, { defaultValue: undefined })).toEqualTypeOf<State<undefined>>()

  /** 调用者可能收到直接值或 getter。 */
  function fromSource(input: number | (() => string)) {
    return state(input)
  }
  expectTypeOf(fromSource).returns.toEqualTypeOf<State<number | string>>()
})

test('函数来源按需计算对象并缓存，上游更新后才产生新结果', () => {
  const scope = createRoot(dispose => {
    const count = createState(2)
    let calls = 0
    const node = state(() => {
      calls++
      return { count: val(count) }
    })
    const mapped = state(() => {
      /** 本次读取的计数值。 */
      const value = val(count)
      expectTypeOf(value).toEqualTypeOf<number>()
      return value * 2
    })
    return { count, node, mapped, calls: () => calls, dispose }
  })
  try {
    expect(scope.calls()).toBe(0)
    const first = val(scope.node)
    expect(first).toEqual({ count: 2 })
    expect(scope.calls()).toBe(1)
    expect(val(scope.node)).toBe(first)
    expect(scope.calls()).toBe(1)
    expect(val(scope.mapped)).toBe(4)
    scope.count.set(3)
    flush()
    expect(scope.calls()).toBe(1)
    const second = val(scope.node)
    expect(second).toEqual({ count: 3 })
    expect(second).not.toBe(first)
    expect(val(scope.node)).toBe(second)
    expect(scope.calls()).toBe(2)
    expect(val(scope.mapped)).toBe(6)
  } finally {
    scope.dispose()
  }
})

test('默认值节点可以独立写入，函数默认值仅在选中时计算并跟随依赖', () => {
  const scope = createRoot(dispose => {
    const count = createState<number | undefined>(1)
    const fallback = createState(4)
    let calls = 0
    const node = state(count, {
      defaultValue: () => {
        calls++
        return val(fallback)
      },
    })
    return { count, fallback, node, calls: () => calls, dispose }
  })
  try {
    expect(val(scope.node)).toBe(1)
    expect(scope.calls()).toBe(0)
    scope.node.set(9)
    flush()
    expect(val(scope.node)).toBe(9)
    expect(val(scope.count)).toBe(1)
    scope.count.set(undefined)
    flush()
    expect(val(scope.node)).toBe(4)
    expect(scope.calls()).toBe(1)
    expect(val(scope.node)).toBe(4)
    expect(scope.calls()).toBe(1)
    scope.fallback.set(5)
    flush()
    expect(val(scope.node)).toBe(5)
  } finally {
    scope.dispose()
  }
})

test('来源为空时回默认值，更新后继续跟随且不吞 false、0 或空字符串', () => {
  const { fieldValue, view, dispose } = createRoot(dispose => {
    const fieldValue = createState<string | number | boolean | null | undefined>(
      undefined,
    )
    const view = state(fieldValue, { defaultValue: '默认' })
    return { fieldValue, view, dispose }
  })
  expect(val(view)).toBe('默认')
  expect(val(fieldValue)).toBeUndefined()
  for (const value of [false, 0, '', '内容']) {
    fieldValue.set(value)
    flush()
    expect(val(view)).toBe(value)
  }
  fieldValue.set(null)
  flush()
  expect(val(view)).toBe('默认')
  fieldValue.set(undefined)
  flush()
  expect(val(view)).toBe('默认')
  dispose()
})

test('等待 Promise 完成后才对最终值应用默认，包括完成为 State 的来源', async () => {
  const deferred = Promise.withResolvers<undefined | State<undefined>>()
  const view = state(deferred.promise, { defaultValue: '完成默认' })
  expect(() => val(view)).toThrow(NotReadyError)
  deferred.resolve(state(undefined))
  await slice(view)
  expect(val(view)).toBe('完成默认')
  const plain = state(Promise.resolve(undefined), { defaultValue: '默认' })
  await slice(plain)
  expect(val(plain)).toBe('默认')
})

test('从完整 Source 读取内容类型，默认字面量保持窄类型', () => {
  createRoot(dispose => {
    const optionalGap = createState<'sm' | 'md' | 'lg' | undefined>(undefined)
    const options: { gap?: Source<'sm' | 'md' | 'lg' | undefined> } = {
      gap: optionalGap,
    }
    const gap = state(options.gap, { defaultValue: 'md' })
    expectTypeOf(gap).toEqualTypeOf<State<'sm' | 'md' | 'lg'>>()
    expectTypeOf(state(undefined, { defaultValue: 'top' })).toEqualTypeOf<
      State<'top'>
    >()
    expect(val(gap)).toBe('md')
    dispose()
  })
})

interface Deferred<V> {
  promise: Promise<V>
  resolve(value: V): void
  reject(reason: unknown): void
}

/** 创建由测试主动结算的 Promise。 */
function createDeferred<V>(): Deferred<V> {
  let resolve!: (value: V) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<V>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

test('state 按来源身份复用默认 State', async () => {
  const deferred = createDeferred<number>()
  const view = state(deferred.promise)

  expectTypeOf(view).toEqualTypeOf<State<number>>()
  expect(view._read).toThrow(NotReadyError)

  deferred.resolve(8)
  await resolve(view._read)

  expect(view._read()).toBe(8)
})

test('state 接受 compute 与 sideEffect，普通 map 数据属性不执行', async () => {
  /** 对象中的业务数据保持原引用。 */
  const data = { map: (value: number) => value * 2 }

  expect(val(state(data))).toBe(data)
  /** 来源函数直到读取才执行。 */
  const initialize = vi.fn(() => 0)

  /** 两段表达只建立一次来源节点。 */
  const count = state(initialize)

  /** 返回对象用于检查重复读取的身份。 */
  const action = vi.fn((value: number) => ({ count: value * 2 }))

  /** 第一项是持续输入，第二项是按需计算。 */
  const node = state(count, action)

  expectTypeOf(node).toEqualTypeOf<State<{ count: number }>>()
  expect(initialize).not.toHaveBeenCalled()
  expect(action).not.toHaveBeenCalled()

  /** 首次计算的对象结果。 */
  const first = val(node)

  expect(first).toEqual({ count: 0 })
  expect(val(node)).toBe(first)
  expect(initialize).toHaveBeenCalledTimes(1)
  expect(action).toHaveBeenCalledExactlyOnceWith(0)
  count.set(2)
  flush()
  expect(action).toHaveBeenCalledTimes(1)
  expect(val(node)).toEqual({ count: 4 })
  expect(action).toHaveBeenNthCalledWith(2, 2)

  /** 尚未完成的新输入不泄漏为派生节点的当前值。 */
  const request = Promise.withResolvers<number>()

  count.set(request.promise)
  expect(val(node)).toEqual({ count: 4 })

  /** 无须额外 flush，切片等待同一输入工作。 */
  const selected = slice(node)

  request.resolve(10)
  expect(await selected).toEqual({ count: 20 })
  expect(action).toHaveBeenCalledTimes(3)
  if (false) {
    // @ts-expect-error state 配置不再提供 map。
    state(createState(1), { map: data.map })
  }
})

test('映射视图复用当前结果，切换分支后跟随新来源，并随所属作用域释放', () => {
  const enabledState = createState(true)
  const first = createState(2)
  const second = createState(5)
  let mappingCount = 0
  const { view, dispose } = createRoot(dispose => {
    const selected = state(enabledState, enabled => {
      mappingCount += 1
      return enabled ? first : second
    })
    const view = state(selected, value => {
      return value * 2
    })
    return { view, dispose }
  })

  expect(val(view)).toBe(4)
  const initialCount = mappingCount
  expect(val(view)).toBe(4)
  expect(mappingCount).toBe(initialCount)

  first.set(3)
  flush()
  expect(val(view)).toBe(6)
  enabledState.set(false)
  flush()
  expect(val(view)).toBe(10)
  const switchedCount = mappingCount
  first.set(8)
  flush()
  expect(val(view)).toBe(10)
  expect(mappingCount).toBe(switchedCount)
  second.set(7)
  flush()
  expect(val(view)).toBe(14)

  dispose()
  const disposedCount = mappingCount
  enabledState.set(true)
  flush()
  second.set(9)
  flush()
  expect(mappingCount).toBe(disposedCount)
})

test('异步来源完成后执行转换', async () => {
  const deferred = createDeferred<number>()
  /** 异步来源只接入一次。 */
  const source = state(deferred.promise)
  const view = state(() => `value:${val(source)}`)
  const observedValues: (string | undefined)[] = []
  const { read, dispose } = createRoot(dispose => ({
    read: createMemo(() => {
      const value = val(view)
      observedValues.push(value)
      return value
    }),
    dispose,
  }))

  expectTypeOf(view).toEqualTypeOf<State<string>>()
  expect(observedValues).toEqual([])
  expect(read).toThrow(NotReadyError)

  deferred.resolve(8)
  await resolve(read)

  expect(read()).toBe('value:8')
  expect(observedValues).toEqual(['value:8'])
  dispose()
})

test('普通计算返回的 Promise 保留异步完成类型', async () => {
  const scope = createRoot(dispose => {
    /** 两个独立来源保持原来的生命周期。 */
    const first = createState(2)
    /** 第二条计算链的来源。 */
    const second = createState(2)
    return {
      first: state(() => Promise.resolve(val(first) + 1)),
      second: state(() => Promise.resolve(val(second) * 2)),
      dispose,
    }
  })
  try {
    expectTypeOf(scope.first).toEqualTypeOf<State<number>>()
    expectTypeOf(scope.second).toEqualTypeOf<State<number>>()
    await Promise.all([
      resolve(scope.first._read),
      resolve(scope.second._read),
    ])
    expect(scope.first._read()).toBe(3)
    expect(scope.second._read()).toBe(4)
  } finally {
    scope.dispose()
  }
})

test('同一 Promise 跨 owner 消费，首消费者卸载不终止其他消费者', async () => {
  const request = Promise.withResolvers<number>()
  let first: State<number> | undefined
  const stopFirst = createRoot(dispose => {
    first = state(request.promise)
    createEffect(first._read, () => {})
    return dispose
  })
  flush()
  stopFirst()
  const values: number[] = []
  const second = createRoot(dispose => {
    const view = state(request.promise)
    createEffect(view._read, value => {
      values.push(value)
    })
    return { view, dispose }
  })
  try {
    request.resolve(7)
    await expect.poll(() => values).toEqual([7])
    second.dispose()
    for (let index = 0; index < 3; index++)
      expect(state(request.promise)._read()).toBe(7)
    const third = createRoot(dispose => ({
      view: state(request.promise),
      dispose,
    }))
    try {
      expect(third.view._read()).toBe(7)
    } finally {
      third.dispose()
    }
  } finally {
    second.dispose()
  }
})

test('失败的共享 Promise 在失去全部观察后仍保留原始失败', async () => {
  const request = Promise.withResolvers<number>()
  const view = state(request.promise)
  const error = new Error('共享请求失败')
  const outcome = resolve(view._read)
  request.reject(error)
  await expect(outcome).rejects.toBe(error)
  for (let index = 0; index < 3; index++)
    expect(view._read).toThrow('共享请求失败')
  await expect(resolve(state(request.promise)._read)).rejects.toBe(error)
})

test('普通值转换提供可写节点，保留原值身份', () => {
  const value = { count: 2 }
  const view = state(value)
  expectTypeOf(view).toEqualTypeOf<State<{ count: number }>>()
  expect(view._read()).toBe(value)
  expect(isState(view)).toBe(true)
  expect('set' in view).toBe(true)
  expect(state(view, value => {
    return value.count * 2
  })._read()).toBe(4)
})

test('函数来源缓存计算并跟随依赖，函数结果保持数据，作用域释放停止计算', () => {
  const count = createState(1)
  const handler = () => 7
  let computations = 0
  const scope = createRoot(dispose => ({
    view: state(() => {
      computations++
      return val(count) * 2
    }),
    handler: state(() => handler),
    dispose,
  }))
  try {
    expectTypeOf(scope.view).toEqualTypeOf<State<number>>()
    expectTypeOf(scope.handler).toEqualTypeOf<State<() => number>>()
    expect(scope.view._read()).toBe(2)
    expect(scope.view._read()).toBe(2)
    expect(computations).toBe(1)
    expect(scope.handler._read()).toBe(handler)
    count.set(3)
    flush()
    expect(scope.view._read()).toBe(6)
    expect(computations).toBe(2)
    scope.dispose()
    count.set(4)
    flush()
    expect(computations).toBe(2)
  } finally {
    scope.dispose()
  }
})

test('函数来源展开 Promise 与嵌套 thenable，映射接收完成类型，失败由原生传播', async () => {
  const request = Promise.withResolvers<number>()
  const thenable = {
    then(deliver: (value: Promise<number>) => unknown) {
      deliver(request.promise)
    },
  }
  const scope = createRoot(dispose => {
    /** 函数来源各自只创建一次，等待完成后读取其结果。 */
    const first = state(() => request.promise)
    /** 第二条转换链保持独立来源。 */
    const second = state(() => request.promise)
    return {
      view: state(() => Promise.resolve(thenable)),
      mapped: state(() => {
        /** 已完成的异步值。 */
        const value = val(first)
        expectTypeOf(value).toEqualTypeOf<number>()
        return value * 2
      }),
      shorthand: state(() => val(second) + 1),
      dispose,
    }
  })
  try {
    expectTypeOf(scope.view).toEqualTypeOf<State<number>>()
    expect(scope.view._read).toThrow(NotReadyError)
    request.resolve(5)
    await Promise.all([
      resolve(scope.view._read),
      resolve(scope.mapped._read),
      resolve(scope.shorthand._read),
    ])
    expect(scope.view._read()).toBe(5)
    expect(scope.mapped._read()).toBe(10)
    expect(scope.shorthand._read()).toBe(6)
  } finally {
    scope.dispose()
  }
  const error = new Error('计算来源失败')
  const failure = createRoot(dispose => ({
    view: state(() => Promise.reject<number>(error)),
    dispose,
  }))
  try {
    await expect(resolve(failure.view._read)).rejects.toBe(error)
  } finally {
    failure.dispose()
  }
})

test('异步映射完成后才选默认值，同一轮等待不重放 mapper', async () => {
  const request = Promise.withResolvers<undefined>()
  const mapper = vi.fn(() => request.promise)
  const node = createRoot(() =>
    state(() => mapper(), { defaultValue: '缺省' }),
  )
  expectTypeOf(node).toEqualTypeOf<State<'缺省'>>()
  expect(mapper).not.toHaveBeenCalled()
  expect(() => val(node)).toThrow(NotReadyError)
  expect(mapper).toHaveBeenCalledTimes(1)
  request.resolve(undefined)
  await slice(node)
  expect(val(node)).toBe('缺省')
  expect(val(node)).toBe('缺省')
  expect(mapper).toHaveBeenCalledTimes(1)
})

test('默认 Promise 交给异步读取，默认函数返回的函数保留为数据', async () => {
  const request = Promise.withResolvers<number>()
  const node = state(undefined, { defaultValue: request.promise })
  expect(() => val(node)).toThrow(NotReadyError)
  request.resolve(7)
  await slice(node)
  expect(val(node)).toBe(7)
  expect(val(node)).toBe(7)

  const handler = vi.fn(() => '内容')
  const withHandler = state(undefined, { defaultValue: () => handler })
  expect(val(withHandler)).toBe(handler)
  expect(val(withHandler)).toBe(handler)
  expect(handler).not.toHaveBeenCalled()
})

test('mapper 作为 sideEffect 跟踪读取，默认 State 与函数只在选中时消费', () => {
  const scope = createRoot(dispose => {
    const base = createState<number | undefined>(1)
    const offset = createState(10)
    const fallback = createState('缺省')
    const mapper = vi.fn((value: number | undefined) =>
      value == null ? undefined : value + val(offset),
    )
    const defaultValue = vi.fn(() => ({ label: val(fallback) }))
    return {
      base,
      offset,
      fallback,
      mapper,
      defaultValue,
      node: state(() => mapper(val(base)), { defaultValue }),
      dispose,
    }
  })
  try {
    expect(val(scope.node)).toBe(11)
    expect(scope.defaultValue).not.toHaveBeenCalled()
    scope.offset.set(20)
    flush()
    expect(val(scope.node)).toBe(21)
    expect(scope.mapper).toHaveBeenCalledTimes(2)
    scope.base.set(undefined)
    flush()
    expect(val(scope.node)).toEqual({ label: '缺省' })
    const cached = val(scope.node)
    expect(val(scope.node)).toBe(cached)
    expect(scope.defaultValue).toHaveBeenCalledTimes(1)
    scope.fallback.set('更新缺省')
    flush()
    expect(val(scope.node)).toEqual({ label: '更新缺省' })
    expect(scope.mapper).toHaveBeenCalledTimes(3)
    const directDefault = state(undefined, { defaultValue: scope.fallback })
    expect(val(directDefault)).toBe('更新缺省')
    scope.fallback.set('再次更新')
    flush()
    expect(val(directDefault)).toBe('再次更新')
  } finally {
    scope.dispose()
  }
})

test('转换首读前被本地覆盖，不执行尚未读取的转换来发现上游', () => {
  const scope = createRoot(dispose => {
    const base = createState(1)
    const mapper = vi.fn((value: number) => value * 2)
    const node = state(() => mapper(val(base)), { defaultValue: 0 })
    return { base, mapper, node, dispose }
  })
  try {
    scope.node.set(9)
    flush()
    scope.base.set(3)
    flush()
    expect(scope.mapper).not.toHaveBeenCalled()
    expect(val(scope.node)).toBe(9)
    expect(scope.mapper).not.toHaveBeenCalled()
  } finally {
    scope.dispose()
  }
})

for (const kind of ['默认函数', 'mapper 返回节点'] as const) {
  test(`${kind}的来源归创建作用域，首个消费者退出后继续更新`, () => {
    let computes = 0
    const scope = createRoot(dispose => {
      const count = state(1)
      const read = () => {
        computes++
        return val(count)
      }
      const node =
        kind === '默认函数'
          ? state(undefined, { defaultValue: read })
          : state(() => state(read))
      return { count, node, dispose }
    })
    try {
      createRoot(dispose => {
        expect(val(scope.node)).toBe(1)
        dispose()
      })
      scope.count.set(2)
      flush()
      expect(val(scope.node)).toBe(2)
      expect(computes).toBe(2)
      scope.dispose()
      scope.count.set(3)
      flush()
      expect(val(scope.node)).toBe(2)
      expect(computes).toBe(2)
    } finally {
      scope.dispose()
    }
  })
}

test('派生以 State 为起点，结果可以继续作为 State 派生', () => {
  const base = state(3)
  const doubled = state(base, n => {
    return n * 2
  })
  expectTypeOf(doubled).toEqualTypeOf<State<number>>()
  expect(val(state(doubled, n => {
    return n + 1
  }))).toBe(7)
  doubled.set(10)
  flush()
  expect(val(doubled)).toBe(10)
  expect(val(base)).toBe(3)
  base.set(4)
  flush()
  expect(val(doubled)).toBe(8)

})

test('工具和普通 sideEffect 均保留首次读取前的本地覆盖，不提前计算转换', () => {
  const scope = createRoot(dispose => {
    const base = createState(1)
    const mapper = vi.fn((n: number) => n * 2)
    const mapped = state(() => mapper(val(base)))
    const direct = createState(() => mapper(val(base)))
    return { base, mapper, mapped, direct, dispose }
  })
  try {
    scope.mapped.set(9)
    scope.direct.set(9)
    flush()
    scope.base.set(3)
    flush()
    expect(scope.mapper).not.toHaveBeenCalled()
    expect(val(scope.mapped)).toBe(9)
    expect(val(scope.direct)).toBe(9)
    expect(scope.mapper).not.toHaveBeenCalled()
    expect(val(scope.mapped)).toBe(9)
    expect(val(scope.direct)).toBe(9)
    expect(scope.mapper).not.toHaveBeenCalled()
  } finally {
    scope.dispose()
  }
})

test('字段映射直接返回 Source，类型和运行值都展开为完成值', () => {
  const { selected, first, second, mapped, dispose } = createRoot(dispose => {
    const first = createState<string | undefined>('第一份')
    const second = createState<string | undefined>('第二份')
    const selected = createState({ size: first })
    const props: { size?: Source<string | undefined> } = {
      get size() {
        return val(selected).size
      },
    }
    const mapped = state(() => props.size)
    expectTypeOf(mapped).toEqualTypeOf<State<string | undefined>>()
    return { selected, first, second, mapped, dispose }
  })
  try {
    expect(val(mapped)).toBe('第一份')
    selected.set({ size: second })
    flush()
    expect(val(mapped)).toBe('第二份')
    first.set('第一份已更新')
    flush()
    expect(val(mapped)).toBe('第二份')
    second.set('第二份已更新')
    flush()
    expect(val(mapped)).toBe('第二份已更新')
  } finally {
    dispose()
  }
})

test('mapper 创建的新 Promise 只随上游变化生产一次，普通函数保持数据', async () => {
  let calls = 0
  const handler = vi.fn(() => '业务函数')
  const count = createState(2)
  const { mapped, functionValue, dispose } = createRoot(dispose => ({
    mapped: state(count, value => {
      calls++
      return Promise.resolve(value * 2)
    }),
    functionValue: state(() => handler),
    dispose,
  }))
  expectTypeOf(mapped).toEqualTypeOf<State<number>>()
  expectTypeOf(functionValue).toEqualTypeOf<State<typeof handler>>()
  try {
    expect(await slice(mapped)).toBe(4)
    expect(calls).toBe(1)
    count.set(3)
    flush()
    expect(await slice(mapped)).toBe(6)
    expect(calls).toBe(2)
    expect(val(functionValue)).toBe(handler)
    expect(handler).not.toHaveBeenCalled()
  } finally {
    dispose()
  }
})

test.each(['普通来源', 'State'])(
  '%s 的映射 Promise 通过对象携带 State，接回来源后后继持续更新',
  async kind => {
    let calls = 0
    const values: string[] = []
    const inner = createState('初值')
    const scope = createRoot(dispose => {
      const input = { value: Promise.resolve({ label: inner }) }
      const mapper = (props: typeof input) => {
        calls++
        return props.value
      }
      const source = kind === 'State' ? state(input) : input
      const completed = state(() => mapper(val(source)))
      const mapped = state(completed, result => {
        return result.label
      })
      const next = state(mapped, value => {
        expectTypeOf(value).toEqualTypeOf<string>()
        return `${value}。`
      })
      createEffect(() => val(next), value => {
        values.push(value)
      })
      return { next, dispose }
    })
    try {
      expect(await resolve(() => val(scope.next))).toBe('初值。')
      flush()
      expect(values).toEqual(['初值。'])
      inner.set('新值')
      flush()
      expect(val(scope.next)).toBe('新值。')
      expect(calls).toBe(1)
      expect(values).toEqual(['初值。', '新值。'])
    } finally {
      scope.dispose()
    }
  },
)

test('映射返回的 State 更新时可以撤销下游的本地覆盖', () => {
  const scope = createRoot(dispose => {
    const inner = createState(2)
    const fromState = state(() => inner)
    return {
      inner,
      fromState,
      localState: createState(fromState),
      dispose,
    }
  })
  try {
    scope.localState.set(9)
    flush()
    expect(val(scope.localState)).toBe(9)
    expect(val(scope.fromState)).toBe(2)
    expect(val(scope.localState)).toBe(9)
    scope.inner.set(3)
    flush()
    expect(val(scope.localState)).toBe(3)
  } finally {
    scope.dispose()
  }
})

test('转换中的原生 signal 读取同样建立依赖，更新仍等到读取才计算', () => {
  const scope = createRoot(dispose => {
    const base = createState(1)
    const [offset, setOffset] = createSignal(0)
    const mapper = vi.fn((n: number) => n + offset())
    const mapped = state(() => mapper(val(base)))
    return { base, setOffset, mapper, mapped, local: createState(mapped), dispose }
  })
  try {
    expect(val(scope.mapped)).toBe(1)
    scope.local.set(9)
    flush()
    scope.setOffset(2)
    flush()
    expect(scope.mapper).toHaveBeenCalledTimes(1)
    expect(val(scope.mapped)).toBe(3)
    expect(val(scope.local)).toBe(3)
    expect(scope.mapper).toHaveBeenCalledTimes(2)

    scope.base.set(4)
    flush()
    expect(scope.mapper).toHaveBeenCalledTimes(2)
    expect(val(scope.local)).toBe(6)
    expect(val(scope.mapped)).toBe(6)
    expect(scope.mapper).toHaveBeenCalledTimes(3)
  } finally {
    scope.dispose()
  }
})

test('映射切换到同值 State 时后继仍计算，消费者动作按结果去重', () => {
  let nextCalls = 0
  const values: string[] = []
  const selected = createState(true)
  const first = createState('相同值')
  const second = createState('相同值')
  const scope = createRoot(dispose => {
    const mapped = state(selected, enabled => {
      return enabled ? first : second
    })
    const next = state(mapped, value => {
      nextCalls++
      return `${value}。`
    })
    createEffect(() => val(next), value => {
      values.push(value)
    })
    return { next, dispose }
  })
  try {
    flush()
    expect(val(scope.next)).toBe('相同值。')
    selected.set(false)
    flush()
    expect(val(scope.next)).toBe('相同值。')
    expect(nextCalls).toBe(2)
    expect(values).toEqual(['相同值。'])
    second.set('新值')
    flush()
    expect(val(scope.next)).toBe('新值。')
  } finally {
    scope.dispose()
  }
})

test('显式派生链随写入失效，读取时按链计算并缓存对象', () => {
  const { count, next, firstMapper, secondMapper, dispose } = createRoot(dispose => {
    const count = createState(3)
    const firstMapper = vi.fn((value: number) => value % 2)
    const secondMapper = vi.fn((value: number) => ({ value }))
    const first = state(count, firstMapper)
    const next = state(first, secondMapper)
    return { count, next, firstMapper, secondMapper, dispose }
  })
  try {
    count.set(5)
    flush()
    expect(firstMapper).not.toHaveBeenCalled()
    expect(secondMapper).not.toHaveBeenCalled()

    const first = val(next)
    expect(first).toEqual({ value: 1 })
    expect(val(next)).toBe(first)
    expect(firstMapper).toHaveBeenCalledTimes(1)
    expect(secondMapper).toHaveBeenCalledTimes(1)

    count.set(7)
    flush()
    expect(firstMapper).toHaveBeenCalledTimes(1)
    expect(secondMapper).toHaveBeenCalledTimes(1)
    const second = val(next)
    expect(second).toEqual(first)
    expect(second).not.toBe(first)
    expect(val(next)).toBe(second)
    expect(firstMapper).toHaveBeenCalledTimes(2)
    expect(secondMapper).toHaveBeenCalledTimes(2)
  } finally {
    dispose()
  }
})

test('先声明派生再登记更新，首读包含更新且空提交后复用结果', () => {
  const { counter, view, dispose } = createRoot(dispose => {
    const counter = createState(() => ({ n: 3 }))
    return { counter, view: state(counter, s => {
      return {
        n: s.n * 2
      }
    }), dispose }
  })
  try {
    counter.set(s => ({ n: s.n + 1 }))
    const first = val(view)
    expect(first).toEqual({ n: 8 })
    flush()
    expect(val(view)).toBe(first)
  } finally {
    dispose()
  }
})

test('等待中的派生作用域释放后，异步完成不再提交动作', async () => {
  const request = Promise.withResolvers<State<number>>()
  const inner = createState(3)
  const observed = vi.fn()
  let calls = 0
  const dispose = createRoot(dispose => {
    const mapped = state(() => {
      calls++
      return request.promise
    })
    expectTypeOf(mapped).toEqualTypeOf<State<number>>()
    createEffect(() => val(mapped), observed)
    return dispose
  })
  dispose()
  request.resolve(inner)
  await request.promise
  await Promise.resolve()
  flush()
  inner.set(7)
  flush()
  expect(observed).not.toHaveBeenCalled()
  expect(calls).toBe(1)
})

test.each(['显式上游映射', '函数来源'] as const)('%s 同轮切换来源时，旧来源不能接管新分支', kind => {
  const scope = createRoot(dispose => {
    const choose = createState(true)
    const first = createState(1)
    const second = createState(2)
    const node = kind === '显式上游映射'
      ? state(choose, enabled => {
        return enabled ? first : second
      })
      : state(() => val(choose) ? first : second)
    return { choose, first, second, node, dispose }
  })
  try {
    expect(val(scope.node)).toBe(1)
    scope.choose.set(false)
    scope.first.set(3)
    flush()
    expect(val(scope.node)).toBe(2)
    scope.first.set(4)
    flush()
    expect(val(scope.node)).toBe(2)
    scope.second.set(5)
    flush()
    expect(val(scope.node)).toBe(5)
  } finally { scope.dispose() }
})

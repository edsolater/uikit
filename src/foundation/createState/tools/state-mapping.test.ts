/** 验证现有派生入口的 Source 结果类型、异步身份、完成值去重与作用域清理。 */
import { createRoot, createEffect, createSignal, resolve, flush } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import {
  createState,
  state,
  val,
  slice,
  type Source,
  type State,
} from '@/foundation'

test('派生以 State 为起点，结果可以继续作为 State 派生', () => {
  const base = state(3)
  const doubled = state(base, n => n * 2)
  expectTypeOf(doubled).toEqualTypeOf<State<number>>()
  expect(val(state(doubled, n => n + 1))).toBe(7)
  doubled.set(10)
  flush()
  expect(val(doubled)).toBe(10)
  expect(val(base)).toBe(3)
  base.set(4)
  flush()
  expect(val(doubled)).toBe(8)

})

test('首次读取前上游更新撤销派生节点的本地覆盖，计算仍等到读取', () => {
  const scope = createRoot(dispose => {
    const base = createState(1)
    const mapper = vi.fn((n: number) => n * 2)
    const mapped = state(base, mapper)
    const direct = createState(base, { map: mapper })
    return { base, mapper, mapped, direct, dispose }
  })
  try {
    scope.mapped.set(9)
    scope.direct.set(9)
    flush()
    scope.base.set(3)
    flush()
    expect(scope.mapper).not.toHaveBeenCalled()
    expect(val(scope.mapped)).toBe(6)
    expect(val(scope.direct)).toBe(6)
    expect(scope.mapper).toHaveBeenCalledTimes(2)
    expect(val(scope.mapped)).toBe(6)
    expect(val(scope.direct)).toBe(6)
    expect(scope.mapper).toHaveBeenCalledTimes(2)
  } finally {
    scope.dispose()
  }
})

test('字段映射直接返回 Source，类型和运行值都展开为完成值', () => {
  const { selected, first, second, mapped, dispose } = createRoot(dispose => {
    const first = createState<string | undefined>('第一份')
    const second = createState<string | undefined>('第二份')
    const selected = createState({ source: first })
    const props: { size?: Source<string | undefined> } = {
      get size() {
        return val(selected).source
      },
    }
    const mapped = state(state(props), s => s.size)
    expectTypeOf(mapped).toEqualTypeOf<State<string | undefined>>()
    return { selected, first, second, mapped, dispose }
  })
  try {
    expect(val(mapped)).toBe('第一份')
    selected.set({ source: second })
    flush()
    expect(val(mapped)).toBe('第一份')
    first.set('第一份已更新')
    flush()
    expect(val(mapped)).toBe('第一份已更新')
  } finally {
    dispose()
  }
})

test('mapper 创建的新 Promise 只随上游变化生产一次，普通函数保持数据', async () => {
  let calls = 0
  const handler = vi.fn(() => '业务函数')
  const source = createState(2)
  const { mapped, functionValue, dispose } = createRoot(dispose => ({
    mapped: state(source, value => {
      calls++
      return Promise.resolve(value * 2)
    }),
    functionValue: state(state({ handler }), props => props.handler),
    dispose,
  }))
  expectTypeOf(mapped).toEqualTypeOf<State<number>>()
  expectTypeOf(functionValue).toEqualTypeOf<State<typeof handler>>()
  try {
    expect(await slice(mapped)).toBe(4)
    expect(calls).toBe(1)
    source.set(3)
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
      const input = { value: Promise.resolve({ source: inner }) }
      const mapper = (props: typeof input) => {
        calls++
        return props.value
      }
      const completed = kind === 'State' ? state(state(input), mapper) : state(input, mapper)
      const mapped = state(completed, result => result.source)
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
    const fromState = state(createState(1), () => inner)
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
    expect(scope.localState()).toBe(9)
    expect(val(scope.fromState)).toBe(2)
    expect(scope.localState()).toBe(9)
    scope.inner.set(3)
    flush()
    expect(scope.localState()).toBe(3)
  } finally {
    scope.dispose()
  }
})

test('派生只跟踪显式来源，mapper 内部读取只取当时的值', () => {
  const scope = createRoot(dispose => {
    const base = createState(1)
    const [offset, setOffset] = createSignal(0)
    const mapper = vi.fn((n: number) => n + offset())
    const mapped = state(base, mapper)
    return { base, setOffset, mapper, mapped, local: createState(mapped), dispose }
  })
  try {
    expect(val(scope.mapped)).toBe(1)
    scope.local.set(9)
    flush()
    scope.setOffset(2)
    flush()
    expect(val(scope.mapped)).toBe(1)
    expect(val(scope.local)).toBe(9)
    expect(scope.mapper).toHaveBeenCalledTimes(1)

    scope.base.set(4)
    flush()
    expect(scope.mapper).toHaveBeenCalledTimes(1)
    expect(val(scope.local)).toBe(6)
    expect(val(scope.mapped)).toBe(6)
    expect(scope.mapper).toHaveBeenCalledTimes(2)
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
    const mapped = state(selected, enabled => (enabled ? first : second))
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
  const { source, next, firstMapper, secondMapper, dispose } = createRoot(dispose => {
    const source = createState(3)
    const firstMapper = vi.fn((value: number) => value % 2)
    const secondMapper = vi.fn((value: number) => ({ value }))
    const next = state(state(source, firstMapper), secondMapper)
    return { source, next, firstMapper, secondMapper, dispose }
  })
  try {
    source.set(5)
    flush()
    expect(firstMapper).not.toHaveBeenCalled()
    expect(secondMapper).not.toHaveBeenCalled()

    const first = val(next)
    expect(first).toEqual({ value: 1 })
    expect(val(next)).toBe(first)
    expect(firstMapper).toHaveBeenCalledTimes(1)
    expect(secondMapper).toHaveBeenCalledTimes(1)

    source.set(7)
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
  const { source, view, dispose } = createRoot(dispose => {
    const source = createState(() => ({ n: 3 }))
    return { source, view: state(source, s => ({ n: s.n * 2 })), dispose }
  })
  try {
    source.set(s => ({ n: s.n + 1 }))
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
    const mapped = state(state({}), () => {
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
      ? state(choose, enabled => enabled ? first : second)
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

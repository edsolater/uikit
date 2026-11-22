import { NotReadyError, createRoot, flush } from 'solid-js'
import { expect, expectTypeOf, test } from 'vitest'
import { createState, type State } from '../state'
import { val } from '../read'
import type { Source } from '../source'
import { state } from './state'
import { slice } from '../read'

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

test('函数来源按需计算对象并缓存，上游更新后才产生新结果', () => {
  const scope = createRoot(dispose => {
    const count = createState(2)
    let calls = 0
    const node = state(() => {
      calls++
      return { count: val(count) }
    })
    const mapped = state(
      () => val(count),
      value => {
        expectTypeOf(value).toEqualTypeOf<number>()
        return value * 2
      },
    )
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

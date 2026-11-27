/** 验证第三方读写端的转交、更新跟随与 State 读取协议。 */
import { createRoot, createSignal, flush } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createStateFromSignal } from './createStateFromSignal'
import { createEffect } from '../../createEffect'
import { slice } from './slice'
import { val } from './val'

test('写入时立即坍缩，第三方收到完成值，相对更新仅执行一次', async () => {
  const scope = createRoot(dispose => {
    const [read, write] = createSignal(1)
    const setter = vi.fn(write)
    const count = createStateFromSignal(read, setter)
    const observed: number[] = []
    createEffect(count, n => { observed.push(n) })
    return { read, write, setter, count, observed, dispose }
  })
  try {
    flush()
    expectTypeOf(val(scope.count)).toEqualTypeOf<number>()
    expect(val(scope.count)).toBe(1)
    expect(scope.count.set(3)).toBe(scope.count)
    flush()
    expect(scope.read()).toBe(3)
    expect(val(scope.count)).toBe(3)
    const increment = vi.fn((n: number) => n + 1)
    scope.count.set(increment)
    expect(increment).toHaveBeenCalledTimes(1)
    expect(scope.setter).toHaveBeenLastCalledWith(4)
    flush()
    expect(scope.setter).toHaveBeenLastCalledWith(4)
    expect(increment).toHaveBeenCalledTimes(1)
    expect(await slice(scope.count)).toBe(4)
    scope.write(8)
    flush()
    expect(val(scope.count)).toBe(8)
    expect(scope.observed).toEqual([1, 3, 4, 8])
  } finally {
    scope.dispose()
  }
})

test('接入可写 Signal 时必须同时提供读取端与写入端', () => {
  expectTypeOf(createStateFromSignal<number>).parameters.toEqualTypeOf<[
    accessor: () => number,
    setter: (value: number) => unknown,
  ]>()
})

test('首次读取前相对写入使用来源值，手动坍缩复用同一次计算', () => {
  const scope = createRoot(dispose => {
    const [read, write] = createSignal(3)
    return { count: createStateFromSignal(read, write), read, dispose }
  })
  try {
    const update = vi.fn((n: number) => n * 2)
    scope.count.set(update)
    expect(update).toHaveBeenCalledTimes(1)
    expect(scope.count.collapse()).toBe(6)
    expect(val(scope.count)).toBe(6)
    flush()
    expect(scope.read()).toBe(6)
    expect(update).toHaveBeenCalledTimes(1)
  } finally {
    scope.dispose()
  }
})

test('首次操作为直接写入时，仍继续跟随第三方的后续更新', () => {
  /** 第三方持有数据，桥接节点尚未读取。 */
  const scope = createRoot(dispose => {
    const [read, write] = createSignal(1)
    return { count: createStateFromSignal(read, write), write, dispose }
  })
  try {
    scope.count.set(3)
    flush()
    expect(val(scope.count)).toBe(3)
    scope.write(7)
    flush()
    expect(val(scope.count)).toBe(7)
  } finally {
    scope.dispose()
  }
})

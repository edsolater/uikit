/** 验证普通函数以 Source 参数参与惰性计算、类型推导和后续更新。 */
import { createRoot, flush, resolve } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createState } from './createState'
import { makeSourceable } from './make-sourceable'
import { val, type Val } from '../read'
import type { Source } from '../source'

test('普通值与 State 混合传入，消费前不计算，消费后缓存并跟随更新', () => {
  const compute = vi.fn((left: number, right: number) => left + right)
  const add = makeSourceable(compute)
  const scope = createRoot(dispose => {
    const left = createState(2)
    return { left, result: add(left, 3), plain: add(4, 5), dispose }
  })
  try {
    expectTypeOf(scope.result).toEqualTypeOf<Source<number>>()
    expect(compute).not.toHaveBeenCalled()
    expect(val(scope.result)).toBe(5)
    expect(val(scope.result)).toBe(5)
    expect(compute).toHaveBeenCalledTimes(1)
    scope.left.set(7)
    flush()
    expect(compute).toHaveBeenCalledTimes(1)
    expect(val(scope.result)).toBe(10)
    expect(val(scope.plain)).toBe(9)
  } finally {
    scope.dispose()
  }
})

test('对象结果的字段直接推导为Source，取字段不计算且读取后跟随更新', () => {
  const compute = vi.fn((value: number) => ({ text: `读数 ${value}`, positive: value > 0 }))
  const describe = makeSourceable(compute)
  const scope = createRoot(dispose => {
    const value = createState(3)
    const result = describe(value)
    const text = result.text
    const positive = result.positive
    return { value, result, text, positive, dispose }
  })
  try {
    expectTypeOf(scope.text).toEqualTypeOf<Source<string>>()
    expectTypeOf(scope.positive).toEqualTypeOf<Source<boolean>>()
    expectTypeOf(scope.result).toExtend<Source<{ text: string; positive: boolean }>>()
    expectTypeOf<Val<typeof scope.result>>().toEqualTypeOf<{ text: string; positive: boolean }>()
    expect(compute).not.toHaveBeenCalled()
    expect(val(scope.text)).toBe('读数 3')
    expect(val(scope.positive)).toBe(true)
    expect(val(scope.result)).toEqual({ text: '读数 3', positive: true })
    expect(compute).toHaveBeenCalledTimes(1)
    scope.value.set(-2)
    flush()
    expect(compute).toHaveBeenCalledTimes(1)
    expect(val(scope.text)).toBe('读数 -2')
    expect(val(scope.positive)).toBe(false)
    expect(val(scope.result)).toEqual({ text: '读数 -2', positive: false })
    expect(compute).toHaveBeenCalledTimes(2)
  } finally {
    scope.dispose()
  }
})

test('可选与剩余参数保持原调用位置，空值不被参数下标替换', () => {
  const optional = makeSourceable((first: number, second?: string) => [first, second] as const)
  const sum = makeSourceable((first: number, ...rest: number[]) => first + rest.reduce((total, value) => total + value, 0))
  const scope = createRoot(dispose => ({
    absent: optional(1),
    explicit: optional(1, undefined),
    present: optional(1, createState('说明')),
    total: sum(1, createState(2), 3),
    dispose,
  }))
  try {
    expectTypeOf(scope.present).toExtend<Source<readonly [number, string | undefined]>>()
    expectTypeOf<Val<typeof scope.present>>().toEqualTypeOf<readonly [number, string | undefined]>()
    expectTypeOf(scope.present[0]).toEqualTypeOf<Source<number>>()
    expect(val(scope.absent)).toEqual([1, undefined])
    expect(val(scope.explicit)).toEqual([1, undefined])
    expect(val(scope.present)).toEqual([1, '说明'])
    expect(val(scope.total)).toBe(6)
    if (false) {
      // 参数值域仍由原函数决定。
      // @ts-expect-error 第二项必须为字符串来源。
      optional(1, 2)
      // @ts-expect-error 剩余参数必须为数字来源。
      sum(1, '2')
    }
  } finally {
    scope.dispose()
  }
})

test('函数参数作为数据传给原算法，不在参数解包时执行', () => {
  const receive = makeSourceable((callback: () => number) => ({ callback }))
  const callback = vi.fn(() => 4)
  const scope = createRoot(dispose => ({ result: receive(callback), dispose }))
  try {
    expect(val(scope.result).callback).toBe(callback)
    expect(callback).not.toHaveBeenCalled()
  } finally {
    scope.dispose()
  }
})

test('Promise 参数等待完成，原函数返回的 State 继续跟随更新', async () => {
  const request = Promise.withResolvers<number>()
  const scope = createRoot(dispose => {
    const inner = createState(3)
    const select = makeSourceable((enabled: number) => enabled ? inner : 0)
    const describe = makeSourceable((value: number) => ({ text: `读数 ${value}` }))
    const result = select(request.promise)
    return { inner, result, text: describe(result).text, dispose }
  })
  try {
    const completed = resolve(() => val(scope.result))
    const completedText = resolve(() => val(scope.text))
    request.resolve(1)
    expect(await completed).toBe(3)
    expect(await completedText).toBe('读数 3')
    scope.inner.set(8)
    flush()
    expect(val(scope.result)).toBe(8)
    expect(val(scope.text)).toBe('读数 8')
  } finally {
    scope.dispose()
  }
})

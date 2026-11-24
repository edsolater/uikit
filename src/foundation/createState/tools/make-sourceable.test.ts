/** 验证普通函数以 Source 参数参与惰性计算、类型推导和后续更新。 */
import { createRoot, flush, resolve } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createState } from './createState'
import { makeSourceable } from './make-sourceable'
import { val } from '../read'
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
    expectTypeOf(scope.present).toEqualTypeOf<Source<readonly [number, string | undefined]>>()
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
    return { inner, result: select(request.promise), dispose }
  })
  try {
    const completed = resolve(() => val(scope.result))
    request.resolve(1)
    expect(await completed).toBe(3)
    scope.inner.set(8)
    flush()
    expect(val(scope.result)).toBe(8)
  } finally {
    scope.dispose()
  }
})

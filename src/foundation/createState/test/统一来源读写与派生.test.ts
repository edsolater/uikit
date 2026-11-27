/** 从公开入口验证静态、动态与异步来源在同一组操作下的结果与时序。 */
import { flush } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createState, derive, set, slice, stateHistoryStack, undefinedState, val, type Source } from '@/index'

test('静态来源直接计算，函数和容器成员保持数据身份', async () => {
  const handler = vi.fn(() => 1)
  const nextHandler = vi.fn(() => 2)
  expect(val(handler)).toBe(handler)
  expect(await slice(handler)).toBe(handler)
  expect(derive(handler, fn => fn)).toBe(handler)
  expect(set(handler, () => nextHandler)).toBe(nextHandler)
  expect(handler).not.toHaveBeenCalled()
  expect(nextHandler).not.toHaveBeenCalled()
  const items = [createState(3)]
  expect(derive(items, list => list[0])).toBe(items[0])
  expect(derive(2, n => n * 3)).toBe(6)
  expect(set(1, 2)).toBe(2)
  expect(set(1, n => n + 2)).toBe(3)
})

test('更新动态来源沿用字段写回、插件身份和只读拒写，切片保留当次工作', async () => {
  const request = Promise.withResolvers<number>()
  const count = createState(request.promise, { plugin: [stateHistoryStack] })
  const selected = slice(count)
  const updated = set(count, 5)
  expectTypeOf(updated).toEqualTypeOf<typeof count>()
  expect(updated).toBe(count)
  expect(val(count)).toBe(5)
  request.resolve(1)
  expect(await selected).toBe(1)
  const row = createState({ amount: 1 })
  const increment = vi.fn((n: number) => n + 2)
  expect(set(row.amount, increment)).toBe(row.amount)
  expect(increment).not.toHaveBeenCalled()
  flush()
  expect(val(row).amount).toBe(3)
  expect(increment).toHaveBeenCalledTimes(1)
  expect(() => set(undefinedState, undefined)).toThrow()
})

test('直接替换异步来源立即交付，只有相对更新和派生才等待原结果', async () => {
  const request = Promise.withResolvers<number>()
  expect(set(request.promise, 5)).toBe(5)
  const replaced = Promise.resolve(4)
  expect(set(request.promise, replaced)).toBe(replaced)
  const relative = set(request.promise, n => n + 2)
  const mapped = derive(request.promise, n => String(n))
  expectTypeOf(relative).toEqualTypeOf<Promise<number>>()
  expectTypeOf(mapped).toEqualTypeOf<Promise<string>>()
  request.resolve(1)
  expect(await relative).toBe(3)
  expect(await mapped).toBe('1')
  const failure = Error('来源失败')
  const rejected = Promise.reject<number>(failure)
  expect(set(rejected, 4)).toBe(4)
  await expect(set(rejected, n => n + 1)).rejects.toBe(failure)
  await expect(derive(rejected, String)).rejects.toBe(failure)
  await expect(slice(rejected)).rejects.toBe(failure)
})

test('业务可按统一来源更新数值并交付派生文本', async () => {
  function caption(source: Source<number>) {
    source = set(source, n => n + 1)
    return derive(source, n => `数量 ${n}`)
  }
  const count = createState(2)
  const label = caption(count)
  expect(val(label)).toBe('数量 3')
  set(count, 7)
  expect(val(label)).toBe('数量 7')
  expect(caption(1)).toBe('数量 2')
  expect(await caption(Promise.resolve(3))).toBe('数量 4')
  function rejectInvalidWrites(source: Source<number>) {
    // @ts-expect-error 数字来源不能写入文本。
    set(source, '错误')
    // @ts-expect-error 数字节点的相对更新必须交付数字。
    set(count, () => '错误')
  }
  expectTypeOf(rejectInvalidWrites).parameter(0).toEqualTypeOf<Source<number>>()
})

/** 默认值快捷入口沿用 State 的来源跟随、值域与独立写入。 */
import { createRoot, flush } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createState } from './createState'
import type { State } from '../index'
import { state } from './state'
import { val } from './val'
import { withDefault } from './with-default'

test('普通来源直接交付选中的值，异步来源完成后才选默认值', async () => {
  const handler = (n: number) => n + 1
  const fallback = vi.fn(() => handler)
  expect(withDefault(handler, fallback)).toBe(handler)
  expect(withDefault(false, fallback)).toBe(false)
  expect(fallback).not.toHaveBeenCalled()
  expect(withDefault(null, fallback)).toBe(handler)
  const request = Promise.withResolvers<number | undefined>()
  const value = withDefault(request.promise, fallback)
  expectTypeOf(value).toEqualTypeOf<Promise<number | typeof handler>>()
  expect(fallback).toHaveBeenCalledTimes(1)
  request.resolve(undefined)
  expect(await value).toBe(handler)
  expect(fallback).toHaveBeenCalledTimes(2)
  const failed = Error('配置载入失败')
  await expect(withDefault(Promise.reject(failed), fallback)).rejects.toBe(failed)
  expect(fallback).toHaveBeenCalledTimes(2)
  const invalid = () => {
    // @ts-expect-error 默认工厂必须能以零参数调用。
    withDefault(undefined, handler)
  }
  expectTypeOf(invalid).toBeFunction()
})

test('动态来源只在缺值分支跟随默认工厂实际读取的 State', () => {
  const input = createState<number | undefined>(2)
  const other = createState(3)
  const fallback = vi.fn(() => val(other))
  const value = withDefault(input, fallback)
  expect(val(value)).toBe(2)
  expect(fallback).not.toHaveBeenCalled()
  input.set(undefined)
  flush()
  expect(val(value)).toBe(3)
  other.set(4)
  flush()
  expect(val(value)).toBe(4)
  input.set(5)
  flush()
  expect(val(value)).toBe(5)
  other.set(6)
  flush()
  expect(val(value)).toBe(5)
  expect(fallback).toHaveBeenCalledTimes(2)
})

test('只补全空值，跟随 State 更新且写入不回写来源', () => {
  const scope = createRoot(dispose => {
    const fieldValue = createState<string | number | boolean | null | undefined>(undefined)
    return { fieldValue, result: withDefault(fieldValue, '缺省'), dispose }
  })
  try {
    expectTypeOf(withDefault(undefined, '缺省')).toEqualTypeOf<'缺省'>()
    expectTypeOf(scope.result).toEqualTypeOf<State<string | number | boolean>>()
    expect(val(scope.result)).toBe('缺省')
    for (const value of [false, 0, '', '内容', null, undefined]) {
      scope.fieldValue.set(value)
      flush()
      expect(val(scope.result)).toBe(value ?? '缺省')
    }
    scope.result.set('本地')
    flush()
    expect(val(scope.result)).toBe('本地')
    expect(val(scope.fieldValue)).toBeUndefined()
    scope.fieldValue.set('更新')
    flush()
    expect(val(scope.result)).toBe('更新')
  } finally {
    scope.dispose()
  }
})

test('回调 State 作为默认值时保留函数身份与参数，不当作默认工厂执行', () => {
  /** 回调只供最终消费者执行。 */
  const handler = vi.fn((text: string) => text.length)

  /** 默认来源可以持有必填参数的函数。 */
  const fallback = createState(() => handler)

  /** 直接读取和持续跟随都交付函数本身。 */
  const direct = val(undefined, fallback)

  /** 持续跟随回调。 */
  const tracked = state(undefined, { defaultValue: fallback })

  /** 普通空值直接选中整个来源。 */
  const selected = withDefault(undefined, fallback)
  expectTypeOf(direct).toEqualTypeOf<typeof handler>()
  expectTypeOf(tracked).toEqualTypeOf<State<typeof handler>>()
  expectTypeOf(selected).toEqualTypeOf<typeof fallback>()
  expectTypeOf(val(undefined, () => fallback)).toEqualTypeOf<typeof handler>()
  expect(val(undefined, { result: () => fallback })).toBe(handler)
  expect(direct).toBe(handler)
  expect(val(tracked)).toBe(handler)
  expect(selected).toBe(fallback)
  expect(handler).not.toHaveBeenCalled()
})

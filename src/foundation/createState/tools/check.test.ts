/** 来源判断保留 checker 的输入类型、函数数据身份与惰性跟随。 */
import { createRoot, flush, resolve } from 'solid-js'
import { and, is, isString, not } from '@edsolater/fnkit'
import { expect, expectTypeOf, test, vi } from 'vitest'
import type { State } from './state'
import type { Source } from '../source'
import { val } from './val'
import { createState } from './createState'
import { check } from './check'

test('checker 在消费时执行，结果缓存并跟随来源与闭包条件更新', () => {
  const scope = createRoot(dispose => {
    const source = createState(1)
    const enabled = createState(true)
    const checker = vi.fn((value: number) => value > 0 && val(enabled))
    const matched = check(source, checker)
    return { source, enabled, checker, matched, dispose }
  })
  try {
    expectTypeOf(scope.matched).toEqualTypeOf<Source<boolean>>()
    expect(scope.checker).not.toHaveBeenCalled()
    expect(val(scope.matched)).toBe(true)
    expect(val(scope.matched)).toBe(true)
    expect(scope.checker).toHaveBeenCalledTimes(1)
    scope.enabled.set(false)
    flush()
    expect(val(scope.matched)).toBe(false)
    scope.source.set(-1)
    expect(val(scope.matched)).toBe(false)
  } finally {
    scope.dispose()
  }
})

test('普通值、类型守卫和 FNKit 组合 checker 保留布尔 Source 结果', () => {
  const scope = createRoot(dispose => {
    const source = createState<string | number | undefined>('正文')
    const isText = check(source, isString)
    const isEmpty = check(source, is(undefined))
    const isPresentText = check(source, and(isString, not(is(''))))
    const isPositive = check(2, value => {
      expectTypeOf(value).toEqualTypeOf<number>()
      return value > 0
    })
    // @ts-expect-error 数字来源不能交给仅接受字符串的 checker。
    check(2, (value: string) => value.length > 0)
    // @ts-expect-error 未知来源也不能通过期望值重载接受窄输入 checker。
    check(createState<unknown>(1), (value: string) => value.length > 0)
    // @ts-expect-error 普通函数必须返回布尔来源，不能作为期望值绕过约束。
    check(source, (value: unknown) => String(value))
    // @ts-expect-error 类构造器也属于函数形态，不能绕过 checker 约束。
    check(source, class Expected {})
    return { source, isText, isEmpty, isPresentText, isPositive, dispose }
  })
  try {
    expectTypeOf(scope.isText).toEqualTypeOf<Source<boolean>>()
    expectTypeOf(scope.source).toEqualTypeOf<State<string | number | undefined>>()
    expect(val(scope.isPositive)).toBe(true)
    expect(val(scope.isText)).toBe(true)
    expect(val(scope.isPresentText)).toBe(true)
    scope.source.set('')
    expect(val(scope.isPresentText)).toBe(false)
    scope.source.set(undefined)
    expect(val(scope.isEmpty)).toBe(true)
    expect(val(scope.isText)).toBe(false)
  } finally {
    scope.dispose()
  }
})

test('期望值按 Object.is 比较完成值，保留 NaN、正负零与原始类型', () => {
  const scope = createRoot(dispose => {
    const source = createState<number | undefined>(NaN, { equals: Object.is })
    return {
      source,
      isNaN: check(source, NaN),
      isPositiveZero: check(source, 0),
      isNegativeZero: check(source, -0),
      isMissing: check(source, undefined),
      isMissingByChecker: check(source, is(undefined)),
      textIsNumber: check(1, '1'),
      dispose,
    }
  })
  try {
    expectTypeOf(scope.isNaN).toEqualTypeOf<Source<boolean>>()
    expect(val(scope.isNaN)).toBe(true)
    expect(val(scope.textIsNumber)).toBe(false)
    scope.source.set(0)
    expect(val(scope.isPositiveZero)).toBe(true)
    expect(val(scope.isNegativeZero)).toBe(false)
    scope.source.set(-0)
    expect(val(scope.isPositiveZero)).toBe(false)
    expect(val(scope.isNegativeZero)).toBe(true)
    scope.source.set(undefined)
    expect(val(scope.isMissing)).toBe(true)
    expect(val(scope.isMissingByChecker)).toBe(true)
  } finally {
    scope.dispose()
  }
})

test('对象期望按引用判断，State 和 Promise 期望作为数据不解包', () => {
  const expected = { label: '正文' }
  const readExpected = vi.fn(() => 1)
  const scope = createRoot(dispose => {
    const source = createState(expected)
    const expectedState = createState(readExpected)
    const promiseExpected = Promise.resolve(1)
    return {
      source,
      matched: check(source, expected),
      stateExpected: check(createState(1), expectedState),
      promiseExpected: check(createState(1), promiseExpected),
      dispose,
    }
  })
  try {
    expect(val(scope.matched)).toBe(true)
    scope.source.set({ label: '正文' })
    expect(val(scope.matched)).toBe(false)
    expect(readExpected).not.toHaveBeenCalled()
    expect(val(scope.stateExpected)).toBe(false)
    expect(readExpected).not.toHaveBeenCalled()
    expect(val(scope.promiseExpected)).toBe(false)
  } finally {
    scope.dispose()
  }
})

test('函数来源以函数数据交给 checker，不被自动调用', () => {
  const handler = vi.fn(() => 3)
  const other = vi.fn(() => 4)
  const scope = createRoot(dispose => {
    const source = createState(() => handler)
    const direct = check(handler, is(handler))
    const matched = check(source, is(handler))
    return { source, direct, matched, dispose }
  })
  try {
    expect(val(scope.direct)).toBe(true)
    expect(val(scope.matched)).toBe(true)
    scope.source.set(() => other)
    expect(val(scope.matched)).toBe(false)
    expect(handler).not.toHaveBeenCalled()
    expect(other).not.toHaveBeenCalled()
  } finally {
    scope.dispose()
  }
})

test('Promise 来源和 checker 返回的 State 沿用完成值与后续跟随', async () => {
  const scope = createRoot(dispose => {
    const condition = createState(true)
    const matched = check(Promise.resolve(2), (value: number) => value > 0 ? condition : false)
    return { condition, matched, dispose }
  })
  try {
    expect(await resolve(() => val(scope.matched))).toBe(true)
    scope.condition.set(false)
    flush()
    expect(val(scope.matched)).toBe(false)
  } finally {
    scope.dispose()
  }
})

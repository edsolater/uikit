// @vitest-environment jsdom
/** 验证 Value 消费已读取的子值，以及格式选项和实例控制的实际输出。 */
import { expect, expectTypeOf, test } from 'vitest'
import { render } from '@solidjs/web'
import { flush } from 'solid-js'
import { createState } from '@/foundation'
import { Text } from '../Text/Text'
import { Value } from './Value'
import type { ValueController } from './Value.prop'

test('按当前子值的实际类型选用格式并保留原生属性', () => {
  const value = createState<number | string | boolean | Date | null>(0.125)
  const dateFormat = createState('YYYY-MM-DD')
  const host = document.createElement('div')
  const dispose = render(() => (
    <Value percent significantDigits={4} dateFormat={dateFormat} maxLength={3} htmlProps={{ title: '当前值' }}>
      {value}
    </Value>
  ), host)
  try {
    expect(host.firstElementChild?.tagName).toBe('SPAN')
    expect(host.firstElementChild?.getAttribute('title')).toBe('当前值')
    expect(host.querySelector('.Numeric')).not.toBeNull()
    expect(host.textContent).toBe('12.50%')
    value.set('12345')
    flush()
    expect(host.textContent).toBe('123…')
    expect(host.querySelector('.Text')).not.toBeNull()
    value.set(false)
    flush()
    expect(host.textContent).toBe('否')
    value.set(new Date(2026, 5, 7, 14, 5))
    flush()
    expect(host.textContent).toBe('2026-06-07')
    dateFormat.set('HH:mm')
    flush()
    expect(host.textContent).toBe('14:05')
    for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, new Date(Number.NaN), null]) {
      value.set(invalid)
      flush()
      expect(host.textContent).toBe('/')
    }
  } finally {
    dispose()
  }
})

test('显式转换在 Controller 子函数之后执行', () => {
  const host = document.createElement('div')
  const dispose = render(() => (
    <>
      <Value number significantDigits={4}>{controller => {
        expectTypeOf(controller).toEqualTypeOf<ValueController<{} | null | undefined>>()
        return controller.props('significantDigits')
      }}</Value>
      <Value string>{false}</Value>
      <Value boolean>{'false'}</Value>
      <Value date dateFormat="HH:mm">{new Date(2026, 5, 7, 14, 5).getTime()}</Value>
      <Value date>{'invalid'}</Value>
      <Value number>{'invalid'}</Value>
      <Value number render={[{ when: () => false, render: () => '自定义内容' }]}>{'14'}</Value>
      <Value<{ amount: number }> render={[{
        when: value => {
          expectTypeOf(value).toEqualTypeOf<{ amount: number }>()
          return true
        },
        render: value => value.amount,
      }]}>{controller => {
        expectTypeOf(controller).toEqualTypeOf<ValueController<{ amount: number }>>()
        return { amount: 2 }
      }}</Value>
      <Value />
    </>
  ), host)
  try {
    expect(Array.from(host.children, element => element.textContent)).toEqual([
      '4.000', 'false', '是', '14:05', '/', '/', '14.0', '2', '/',
    ])
  } finally {
    dispose()
  }
})

test('自定义规则优先接收原值并保留首个命中的空结果', () => {
  interface Money { amount: number; currency: string }
  const money = createState<Money>({ amount: 0, currency: 'CNY' })
  const host = document.createElement('div')
  const dispose = render(() => (
    <Value number render={[
      { when: value => {
        expectTypeOf(value).toEqualTypeOf<Money>()
        return value.amount === 0
      }, render: () => null },
      { when: value => value.currency === 'CNY', render: value => <Text strong>{value.amount} 元</Text> },
      { when: () => true, render: () => '其他币种' },
    ]}>
      {money}
    </Value>
  ), host)
  try {
    expect(host.textContent).toBe('')
    money.set({ amount: 12, currency: 'CNY' })
    flush()
    expect(host.firstElementChild?.querySelector('strong')?.textContent).toBe('12 元')
    money.set({ amount: 12, currency: 'USD' })
    flush()
    expect(host.textContent).toBe('其他币种')
  } finally {
    dispose()
  }
})

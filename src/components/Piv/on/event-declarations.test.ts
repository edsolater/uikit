import { expect, test, vi } from 'vitest'
import { callableObjectSymbol } from '@edsolater/fnkit'
import {
  createEventListenerDiscriptor,
  toListenerDiscriptorPairs,
  toSingleListenerDiscriptorPairs,
  type EventListenerDeclaration,
} from './event-declarations'
import type { EventKey } from './event-listeners'

test('可调用对象可作为事件回调，归一声明时不提前调用', () => {
  const callback = Object.assign(
    vi.fn(() => undefined),
    {
      [callableObjectSymbol]: true as const,
    },
  )
  const [pair] = toListenerDiscriptorPairs([['click', callback]])
  expect(pair[0]).toBe('click')
  expect(pair[1].callback).toBe(callback)
  const descriptor = createEventListenerDiscriptor<EventKey>('click', callback)
  const [complete] = toListenerDiscriptorPairs(descriptor)
  expect(complete[1].callback).toBe(callback)
  expect(callback).not.toHaveBeenCalled()
})

test('单条消费与公开批量入口保留事件及回调顺序', () => {
  const first = vi.fn()
  const second = vi.fn()
  const declarations: NonNullable<EventListenerDeclaration>[] = [
    createEventListenerDiscriptor<EventKey>('click', first, { once: true }),
    ['click', [first, undefined, second]],
    { click: [undefined, second, first], focus: first },
  ]
  const expected = [
    ['click', { event: 'click', callback: first, once: true }],
    ['click', { callback: first }], ['click', { callback: second }],
    ['click', { callback: second }], ['click', { callback: first }],
    ['focus', { callback: first }],
  ]
  expect(declarations.flatMap(toSingleListenerDiscriptorPairs)).toEqual(expected)
  expect(toListenerDiscriptorPairs([undefined, ...declarations])).toEqual(expected)
  expect(first).not.toHaveBeenCalled()
  expect(second).not.toHaveBeenCalled()
})

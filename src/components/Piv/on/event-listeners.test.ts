/**
 * 事件注册清理的单项与多项契约。
 *
 * 验证直接交回单监听器的 cleanup 仍保持 once、取消和两层清理语义。
 *
 * 防止省掉组合包装后产生重复回收或遗留监听。
 */
// @vitest-environment jsdom
import { expect, expectTypeOf, test, vi } from 'vitest'
import { consumeEventListeners, type CancelEventListenerOptions, type EventCallback } from './event-listeners'

test.each([false, true])('once 与重复卸载只清理一次，多监听器=%s', multiple => {
  /** 真实监听器所在元素。 */
  const element = document.createElement('button')
  /** 注册级资源。 */
  const globalCleanup = vi.fn()
  /** 单次事件产生的资源。 */
  const localCleanup = vi.fn()
  /** once 回调只允许执行一次。 */
  const callback = vi.fn(() => localCleanup)
  /** 另一事件在组合清理中也必须被回收。 */
  const otherCleanup = vi.fn()
  /** 单项直接清理与多项组合使用相同声明。 */
  const cleanup = consumeEventListeners(element, {
    click: { once: true, callback, cleanup: globalCleanup },
    ...(multiple ? { pointerdown: { callback: () => {}, cleanup: otherCleanup } } : {}),
  })
  expectTypeOf(cleanup).toEqualTypeOf<() => void>()
  element.click()
  element.click()
  expect(callback).toHaveBeenCalledTimes(1)
  expect(globalCleanup).toHaveBeenCalledTimes(1)
  expect(localCleanup).toHaveBeenCalledTimes(1)
  cleanup()
  cleanup()
  expect(globalCleanup).toHaveBeenCalledTimes(1)
  expect(localCleanup).toHaveBeenCalledTimes(1)
  expect(otherCleanup).toHaveBeenCalledTimes(multiple ? 1 : 0)
})

test('单项回调主动取消后仍只消费当前轮清理，空声明保持可调用的 cleanup', () => {
  /** 取消后不再响应第二次点击。 */
  const element = document.createElement('button')
  /** 当前事件完成后返回的清理仍须被处理。 */
  const localCleanup = vi.fn()
  /** 注册资源只释放一次。 */
  const globalCleanup = vi.fn()
  /** 回调内取消发生在返回本轮 cleanup 之前。 */
  const callback: EventCallback<'click'> = vi.fn(({ cancel }) => {
    cancel()
    return localCleanup
  })
  /** 单项 cleanup 的公开调用方式不接受取消选项。 */
  const cleanup = consumeEventListeners(element, { click: { callback, cleanup: globalCleanup } })
  element.click()
  element.click()
  cleanup()
  expect(callback).toHaveBeenCalledTimes(1)
  expect(globalCleanup).toHaveBeenCalledTimes(1)
  expect(localCleanup).toHaveBeenCalledTimes(1)
  expect(() => consumeEventListeners(element, { click: [] })()).not.toThrow()
})

test.each([false, true])('单个清理出错仍释放其余资源并原样抛出，多监听器=%s', multiple => {
  const element = document.createElement('button')
  const failure = new Error('注册清理失败')
  const globalCleanup = vi.fn(() => { throw failure })
  const localCleanup = vi.fn()
  const click = vi.fn(() => localCleanup)
  const pointerDown = vi.fn()
  const stop = consumeEventListeners(element, {
    click: { callback: click, cleanup: globalCleanup },
    ...(multiple ? { pointerdown: pointerDown } : {}),
  })

  element.click()
  const result = vi.fn(stop)
  expect(result).toThrow()
  expect(result.mock.results[0]?.value).toBe(failure)
  element.click()
  element.dispatchEvent(new Event('pointerdown'))
  stop()
  expect(click).toHaveBeenCalledTimes(1)
  expect(pointerDown).not.toHaveBeenCalled()
  expect(localCleanup).toHaveBeenCalledTimes(1)
  expect(globalCleanup).toHaveBeenCalledTimes(1)
})

test('两层清理和同组清理都出错时保留全部错误和执行顺序', () => {
  const element = document.createElement('button')
  const globalFailure = new Error('注册清理失败')
  const localFailure = new Error('本轮清理失败')
  const otherFailure = new Error('另一监听器清理失败')
  const stop = vi.fn(consumeEventListeners(element, {
    click: {
      callback: () => () => { throw localFailure },
      cleanup: () => { throw globalFailure },
    },
    pointerdown: {
      callback: () => {},
      cleanup: () => { throw otherFailure },
    },
  }))

  element.click()
  expect(stop).toThrow(AggregateError)
  const groupFailure = stop.mock.results[0]!.value as AggregateError
  const clickFailure = groupFailure.errors[0] as AggregateError
  expect(clickFailure).toBeInstanceOf(AggregateError)
  expect(clickFailure.errors[0]).toBe(globalFailure)
  expect(clickFailure.errors[1]).toBe(localFailure)
  expect(groupFailure.errors[1]).toBe(otherFailure)
})

test.each([false, true])('once 回调出错仍在当次清理，两处出错=%s', cleanupThrows => {
  const element = document.createElement('button')
  const callbackFailure = new Error('回调失败')
  const cleanupFailure = new Error('注册清理失败')
  const callback = vi.fn(() => { throw callbackFailure })
  const cleanup = vi.fn(() => {
    if (cleanupThrows) throw cleanupFailure
  })
  const errors: unknown[] = []
  const recordError = (event: ErrorEvent) => {
    errors.push(event.error)
    event.preventDefault()
  }
  window.addEventListener('error', recordError)
  try {
    const stop = consumeEventListeners(element, { click: { once: true, callback, cleanup } })
    element.click()
    element.click()
    expect(callback).toHaveBeenCalledTimes(1)
    expect(cleanup).toHaveBeenCalledTimes(1)
    stop()
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(errors).toHaveLength(1)
    if (cleanupThrows) {
      expect(errors[0]).toBeInstanceOf(AggregateError)
      expect((errors[0] as AggregateError).errors).toEqual([callbackFailure, cleanupFailure])
    } else {
      expect(errors[0]).toBe(callbackFailure)
    }
  } finally {
    window.removeEventListener('error', recordError)
  }
})

test.each([
  ['global', 0, 1],
  ['local', 1, 0],
  [true, 0, 0],
  [false, 1, 1],
] as const)('取消时按选项跳过清理，avoidCleanup=%s', (avoidCleanup, globalRuns, localRuns) => {
  const element = document.createElement('button')
  const globalCleanup = vi.fn()
  const localCleanup = vi.fn()
  let cancel!: (options?: CancelEventListenerOptions) => void
  const stop = consumeEventListeners(element, {
    click: {
      callback: payload => {
        cancel = payload.cancel
        return localCleanup
      },
      cleanup: globalCleanup,
    },
  })

  element.click()
  cancel({ avoidCleanup })
  stop()
  expect(globalCleanup).toHaveBeenCalledTimes(globalRuns)
  expect(localCleanup).toHaveBeenCalledTimes(localRuns)
})

test.each([false, true])('同步嵌套派发分别清理内外两轮，内层取消=%s', cancelInner => {
  const element = document.createElement('button')
  const timeline: string[] = []
  const stop = consumeEventListeners(element, {
    click: {
      callback: ({ event, cancel }) => {
        if (event instanceof MouseEvent) {
          element.dispatchEvent(new Event('click'))
          return () => timeline.push('外层')
        }
        if (cancelInner) cancel({ avoidCleanup: 'local' })
        return () => timeline.push('内层')
      },
      cleanup: () => timeline.push('注册'),
    },
  })

  element.click()
  expect(timeline).toEqual(cancelInner ? ['注册', '外层'] : ['外层'])
  stop()
  expect(timeline).toEqual(cancelInner ? ['注册', '外层'] : ['外层', '注册', '内层'])
})

test('上一轮清理同步派发时保留内层清理', () => {
  const element = document.createElement('button')
  const timeline: string[] = []
  const callback = vi.fn<EventCallback<'click'>>()
    .mockReturnValueOnce(() => element.dispatchEvent(new Event('click')))
    .mockReturnValueOnce(() => timeline.push('内层'))
    .mockReturnValueOnce(() => timeline.push('外层'))
  const stop = consumeEventListeners(element, { click: callback })

  element.click()
  element.click()
  expect(timeline).toEqual(['外层'])
  stop()
  expect(timeline).toEqual(['外层', '内层'])
})

test.each([
  [false, 'local', ['注册', '局部']],
  ['local', false, ['注册']],
] as const)('重复取消采用首次选项，avoidCleanup=%s', (first, second, expected) => {
  const element = document.createElement('button')
  const timeline: string[] = []
  const stop = consumeEventListeners(element, {
    click: {
      callback: ({ cancel }) => {
        cancel({ avoidCleanup: first })
        cancel({ avoidCleanup: second })
        return () => timeline.push('局部')
      },
      cleanup: () => timeline.push('注册'),
    },
  })

  element.click()
  stop()
  expect(timeline).toEqual(expected)
})

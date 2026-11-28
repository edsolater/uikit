/**
 * 事件注册清理的单项与多项契约。
 *
 * 验证直接交回单监听器的 cleanup 仍保持 once、取消和两层清理语义。
 *
 * 防止省掉组合包装后产生重复回收或遗留监听。
 */
// @vitest-environment jsdom
import { expect, expectTypeOf, test, vi } from 'vitest'
import { consumeEventListeners, type EventCallback } from './event-listeners'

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

// @vitest-environment jsdom
import { createRoot } from 'solid-js'
import { afterEach, describe, expect, test } from 'vitest'
import { val } from '@/foundation'
import { draggable } from './draggable'

const disposers: (() => void)[] = []
afterEach(() => disposers.splice(0).forEach(dispose => dispose()))

/** 能力构建需要组件作用域；Controller 在构建返回时即可使用。 */
function build<T>(factory: () => T): T {
  return createRoot(dispose => {
    disposers.push(dispose)
    return factory()
  })
}

describe('draggable controller', () => {
  test('提供启用状态且每次构建相互隔离', async () => {
    const firstResult = build(() => draggable({ payload: 'first' }))
    const secondResult = build(() => draggable({ payload: 'second', disabled: true }))

    expect(val(firstResult.controller.enabled)).toBe(true)
    expect(val(secondResult.controller.enabled)).toBe(false)
    firstResult.controller.disable()
    await expect.poll(firstResult.controller.enabled.accessor).toBe(false)
    expect(val(secondResult.controller.enabled)).toBe(false)
    secondResult.controller.enable()
    await expect.poll(secondResult.controller.enabled.accessor).toBe(true)
  })
})

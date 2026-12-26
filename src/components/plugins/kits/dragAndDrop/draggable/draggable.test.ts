// @vitest-environment jsdom
import { createRoot } from 'solid-js'
import { afterEach, describe, expect, test } from 'vitest'
import { val } from '@/foundation'
import { configPlugin } from '../../../tools/configPlugin'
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
    const firstDraggable_ = build(() => configPlugin(draggable, { payload: 'first' }))
    const secondDraggable_ = build(() => configPlugin(draggable, { payload: 'second', disabled: true }))

    expect(val(firstDraggable_.controller.enabled)).toBe(true)
    expect(val(secondDraggable_.controller.enabled)).toBe(false)
    firstDraggable_.controller.disable()
    await expect.poll(firstDraggable_.controller.enabled.accessor).toBe(false)
    expect(val(secondDraggable_.controller.enabled)).toBe(false)
    secondDraggable_.controller.enable()
    await expect.poll(secondDraggable_.controller.enabled.accessor).toBe(true)
  })
})

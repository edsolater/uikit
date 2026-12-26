// @vitest-environment jsdom
import { createRoot } from 'solid-js'
import { afterEach, describe, expect, test } from 'vitest'
import { val } from '@/foundation'
import { configPlugin } from '../../tools/configPlugin'
import { clickable } from './clickable'

const disposers: (() => void)[] = []
afterEach(() => disposers.splice(0).forEach(dispose => dispose()))

/** 能力构建需要组件作用域；Controller 在构建返回时即可使用。 */
function build<T>(factory: () => T): T {
  return createRoot(dispose => {
    disposers.push(dispose)
    return factory()
  })
}

describe('clickable controller', () => {
  test('无 DOM 时可执行悬停和按压任务', async () => {
    const { controller } = build(() => configPlugin(clickable))

    await controller.hover().result
    await controller.press().result
    await expect.poll(controller.hovered.accessor).toBe(true)
    expect(val(controller.pressed)).toBe(true)

    await controller.unhover().result
    await controller.release().result
    await expect.poll(controller.hovered.accessor).toBe(false)
    expect(val(controller.pressed)).toBe(false)

    await controller.toggleHover().result
    await expect.poll(controller.hovered.accessor).toBe(true)
    await controller.resetHover().result
    await expect.poll(controller.hovered.accessor).toBe(false)
  })

  test('options 初始化状态，多个 Controller 保持独立', () => {
    const firstClickable_ = build(() =>
      configPlugin(clickable, {
        initialHovered: true,
        initialFocused: true,
        initialPressed: true,
      }),
    )
    const secondClickable_ = build(() => configPlugin(clickable))

    expect(firstClickable_.controller).not.toBe(secondClickable_.controller)
    expect(val(firstClickable_.controller.hovered)).toBe(true)
    expect(val(firstClickable_.controller.focused)).toBe(true)
    expect(val(firstClickable_.controller.pressed)).toBe(true)
    expect(val(secondClickable_.controller.hovered)).toBe(false)
    expect(val(secondClickable_.controller.focused)).toBe(false)
    expect(val(secondClickable_.controller.pressed)).toBe(false)
  })
})

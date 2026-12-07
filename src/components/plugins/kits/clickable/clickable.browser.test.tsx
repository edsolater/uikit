/** 在真实浏览器中验证焦点、pointer、键盘点击和实例隔离。 */
import { render } from '@solidjs/web'
import { createRoot } from 'solid-js'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createState, val } from '@/foundation'
import { Card } from '@/components/kits/Card/Card'
import { createInactivePlugin } from '@/components/plugins/tools/createInactivePlugin'
import { Piv } from '../../../Piv/Piv'
import { clickable, type ClickableController } from './clickable'

let dispose: (() => void) | undefined

afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

describe('clickable', () => {
  test('普通点击通知的返回值不会成为事件清理函数', () => {
    const host = document.body.appendChild(document.createElement('div'))
    const results: number[] = []
    dispose = render(() => <Piv use={clickable({ onClick: () => results.push(1) })} />, host)
    const node = host.firstElementChild as HTMLElement
    node.click()
    node.click()
    expect(results).toEqual([1, 1])
    expect(() => dispose?.()).not.toThrow()
    dispose = undefined
  })
  test.each([false, true])('真实 DOM 事件、焦点任务与键盘点击保留，$headless：%s', async $headless => {
    let firstController!: ClickableController
    let secondController!: ClickableController
    const host = document.body.appendChild(document.createElement('div'))

    dispose = render(() => {
      const firstResult = clickable({ $headless })
      const secondResult = clickable({ $headless })
      firstController = firstResult.controller
      secondController = secondResult.controller

      return (
        <>
          <Piv
            use={firstResult}
            htmlProps={{ 'data-testid': 'first', 'role': 'button' }}
          />
          <Piv
            use={secondResult}
            htmlProps={{ 'data-testid': 'second', 'role': 'button' }}
          />
          <Piv use={clickable({ $headless })} htmlProps={{ 'data-testid': 'direct' }} />
          <Piv
            use={clickable({ $headless, tabIndex: 2 })}
            htmlProps={{ 'data-testid': 'configured' }}
          />
        </>
      )
    }, host)

    const first = document.querySelector<HTMLElement>('[data-testid="first"]')!
    const second = document.querySelector<HTMLElement>(
      '[data-testid="second"]',
    )!
    const direct = document.querySelector<HTMLElement>(
      '[data-testid="direct"]',
    )!
    const configured = document.querySelector<HTMLElement>(
      '[data-testid="configured"]',
    )!

    expect(first.tabIndex).toBe(0)
    expect(direct.tabIndex).toBe(0)
    expect(configured.tabIndex).toBe(2)

    first.dispatchEvent(new PointerEvent('pointerenter'))
    first.dispatchEvent(new PointerEvent('pointerdown'))
    await expect.poll(firstController.hovered.accessor).toBe(true)
    expect(val(firstController.pressed)).toBe(true)
    expect(val(secondController.hovered)).toBe(false)
    expect(val(secondController.pressed)).toBe(false)
    expect(second.hasAttribute('data-pressed')).toBe(false)

    first.dispatchEvent(new PointerEvent('pointerup'))
    await expect.poll(firstController.pressed.accessor).toBe(false)

    expect(await firstController.focus().result).toBe(true)
    expect(document.activeElement).toBe(first)
    await expect.poll(firstController.focused.accessor).toBe(true)
    expect(await firstController.blur().result).toBe(true)
    expect(document.activeElement).not.toBe(first)
    await expect.poll(firstController.focused.accessor).toBe(false)

    const onClick = vi.fn()
    first.addEventListener('click', onClick)
    await firstController.focus().result
    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledOnce()
  })
})

const child = createInactivePlugin({
  name: 'child',
  pluginCore({ addProps }) {
    addProps({ htmlProps: { title: '子声明' } })
    return {}
  },
})
const parent = createInactivePlugin({
  name: 'parent',
  pluginCore({ addProps }) {
    addProps({ use: child() })
    addProps({ htmlProps: { title: '父声明' } })
    return {}
  },
})

test('用户声明优先于父能力，父能力优先于子能力', () => {
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(
    () => (
      <>
        <Card use={parent()} />
        <Card use={parent()} htmlProps={{ title: '用户声明' }} />
      </>
    ),
    host,
  )
  const cards = host.querySelectorAll('[title]')
  expect(cards[0].getAttribute('title')).toBe('父声明')
  expect(cards[1].getAttribute('title')).toBe('用户声明')
})

test('能力结果直接使用，控制独立节点，卸载后清理声明事件', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  let first!: ClickableController
  let second!: ClickableController
  const onClick = vi.fn()
  dispose = render(() => {
    const firstCapabilityResult = clickable({ tabIndex: 2, onClick })
    const secondCapabilityResult = clickable()
    first = firstCapabilityResult.controller
    second = secondCapabilityResult.controller
    return (
      <>
        <Card
          use={firstCapabilityResult}
          htmlProps={{ 'data-testid': 'first', 'tabIndex': 7 }}
        />
        <Card use={secondCapabilityResult} htmlProps={{ 'data-testid': 'second' }} />
        <Card use={clickable()} htmlProps={{ 'data-testid': 'raw' }} />
      </>
    )
  }, host)
  expect(first.focus).toBeDefined()
  const firstElement = host.querySelector<HTMLElement>('[data-testid="first"]')!
  expect(firstElement.tabIndex).toBe(7)
  firstElement.dispatchEvent(new PointerEvent('pointerenter'))
  await expect.poll(first.hovered.accessor).toBe(true)
  expect(val(second.hovered)).toBe(false)
  firstElement.dispatchEvent(
    new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }),
  )
  expect(onClick).toHaveBeenCalledOnce()
  expect(await first.focus().result).toBe(true)
  expect(document.activeElement).toBe(firstElement)

  dispose()
  dispose = undefined
  expect(first.focus).toBeDefined()
  expect(first.click).toBeDefined()
  expect(await first.click().result).toBe(false)
  expect(onClick).toHaveBeenCalledOnce()
  expect(await first.focus().result).toBe(false)
  expect(document.activeElement).not.toBe(firstElement)
})

test('条件隐藏时元素方法等待首次接入', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const visible = createState(false)
  const onClick = vi.fn()
  let controller!: ClickableController
  dispose = render(() => {
    const { plugin: letClickable, controller: clickableController } = clickable({ onClick })
    controller = clickableController
    return <Card if={visible} use={letClickable} />
  }, host)
  expect(controller.focus).toBeDefined()
  const pending = controller.focus()
  expect(val(controller.focused)).toBe(false)
  expect(document.activeElement).not.toBe(host.firstElementChild)

  visible.set(true)
  await expect.poll(() => host.querySelector('.Card')).not.toBeNull()
  const element = host.querySelector<HTMLElement>('.Card')!
  expect(await pending.result).toBe(true)
  expect(document.activeElement).toBe(element)
  await expect.poll(controller.focused.accessor).toBe(true)
  expect(await controller.click().result).toBe(true)
  expect(onClick).toHaveBeenCalledOnce()
})

test.each([0, 3])('恢复任务前后释放 Clickable 时，节点仍挂载也不会在退出后点击（%i）', async turns => {
  const host = document.body.appendChild(document.createElement('div'))
  let released = false
  const onClick = vi.fn(() => released)
  const { capability: { plugin: letClickable, controller }, release } = createRoot(release => ({
    capability: clickable({ onClick }),
    release,
  }))
  dispose = render(() => <Piv as="button" use={letClickable} />, host)
  const idle = Promise.withResolvers<IdleRequestCallback>()
  const requestIdle = vi
    .spyOn(window, 'requestIdleCallback')
    .mockImplementation(callback => {
      idle.resolve(callback)
      return 1
    })

  try {
    const pending = controller.click()
    const resume = await idle.promise
    if (turns) {
      resume({ didTimeout: false, timeRemaining: () => 10 })
      for (let turn = 0; turn < turns; turn++) await Promise.resolve()
    }
    released = true
    release()
    expect(host.firstElementChild?.isConnected).toBe(true)
    if (!turns) resume({ didTimeout: false, timeRemaining: () => 10 })
    const clicked = await pending.result
    expect(onClick).toHaveBeenCalledTimes(clicked ? 1 : 0)
    expect(onClick.mock.results.map(result => result.value)).not.toContain(true)
  } finally {
    requestIdle.mockRestore()
  }
})

/**
 * 独立键盘插件的浏览器行为。
 *
 * 聚焦不同宿主并切换临时按键方案，核对实际收到的动作。
 *
 * 检查未处理的按键和子控件的原生操作是否仍然可用。
 */
import { expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from '@/foundation'
import { Button } from '@/components/kits/Button/Button'
import { Piv } from '../../../Piv/Piv'
import { configPlugin } from '../../tools/configPlugin'
import { shortcut } from '@/index'
import { keyboard, type KeyboardController } from './keyboard'

test('显式配置的单动作快捷键沿用修饰键匹配和默认行为约定', ({ onTestFinished }) => {
  const host = document.createElement('div')
  const action = vi.fn(() => false as const)
  const dispose = render(() => {
    const shortcut_ = configPlugin(shortcut, { key: 'Alt+CTRL+j', action })
    return <Piv use={shortcut_} />
  }, host)
  onTestFinished(dispose)
  const element = host.firstElementChild!
  element.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', ctrlKey: true }))
  const event = new KeyboardEvent('keydown', { key: 'j', ctrlKey: true, altKey: true, cancelable: true })
  element.dispatchEvent(event)
  expect(action).toHaveBeenCalledOnce()
  expect(action).toHaveBeenCalledWith({ element, event })
  expect(event.defaultPrevented).toBe(false)
})

test('临时方案只在当前实例栈顶生效，逐层弹出后恢复基础按键', async ({ onTestFinished }) => {
  const host = document.body.appendChild(document.createElement('div'))
  const close = vi.fn()
  const cancel = vi.fn()
  const confirm = vi.fn()
  const other = vi.fn()
  let controller!: KeyboardController
  const dispose = render(() => {
    const keyboard_ = configPlugin(keyboard, { stack: true, shortcuts: { Escape: close } })
    controller = keyboard_.controller
    return <>
      <Piv use={keyboard_} />
      <Piv use={keyboard({ shortcuts: { Escape: other } })} htmlProps={{ tabIndex: -1 }} />
    </>
  }, host)
  onTestFinished(() => { dispose(); host.remove() })
  const [first, second] = host.querySelectorAll<HTMLElement>('[tabindex]')
  expect(first.tabIndex).toBe(0)
  expect(second.tabIndex).toBe(-1)
  first.focus()
  controller.push({ 'Esc, CTRL+J': cancel })
  controller.push({ Enter: confirm })
  await userEvent.keyboard('{Escape}{Enter}')
  expect(confirm).toHaveBeenCalledOnce()
  expect(cancel).not.toHaveBeenCalled()
  expect(close).not.toHaveBeenCalled()
  second.focus()
  await userEvent.keyboard('{Escape}')
  expect(other).toHaveBeenCalledOnce()
  first.focus()
  controller.pop()
  await userEvent.keyboard('{Escape}{Control>}j{/Control}')
  expect(cancel).toHaveBeenCalledTimes(2)
  controller.pop()
  controller.pop()
  await userEvent.keyboard('{Escape}')
  expect(close).toHaveBeenCalledOnce()
})

test('默认不切换方案，按修饰键精确匹配，多个快捷键可以共用动作', async ({ onTestFinished }) => {
  const host = document.body.appendChild(document.createElement('div'))
  const previous = vi.fn()
  const plain = vi.fn()
  const other = vi.fn()
  const dispose = render(() => {
    const keyboard_ = configPlugin(keyboard, {
      shortcuts: { j: plain, 'Alt+CTRL+J, ctrl+alt+Left': previous, 'Crtl+J': other },
    })
    keyboard_.controller.push({ j: other })
    return <Piv use={keyboard_} />
  }, host)
  onTestFinished(() => { dispose(); host.remove() })
  const panel = host.firstElementChild as HTMLElement
  panel.focus()
  await userEvent.keyboard('j{Control>}{Alt>}j{ArrowLeft}{Shift>}j{/Shift}{/Alt}{/Control}')
  expect(previous).toHaveBeenCalledTimes(2)
  expect(plain).toHaveBeenCalledOnce()
  expect(other).not.toHaveBeenCalled()
})

test('区分逗号键与分隔符，识别标点、空格和系统修饰键别名', ({ onTestFinished }) => {
  const host = document.createElement('div')
  const hits: string[] = []
  const dispose = render(() => {
    const keyboard_ = configPlugin(keyboard, {
      shortcuts: {
        'ctrl+,, ctrl+alt+[': () => { hits.push('标点') },
        ',': () => { hits.push('逗号') },
        space: () => { hits.push('空格') },
        'cmd+k, win+l': () => { hits.push('系统键') },
        'Alt+Esc': () => { hits.push('取消') },
        'Ctrl+Shift+Alt+J': () => { hits.push('上一个') },
        'shift+1, shift+,, ctrl+shift+[': () => { hits.push('上档') },
      },
    })
    return <Piv use={keyboard_} />
  }, host)
  onTestFinished(dispose)
  for (const options of [
    { key: ',', ctrlKey: true }, { key: '[', ctrlKey: true, altKey: true }, { key: ',' },
    { key: ' ' }, { key: 'k', metaKey: true }, { key: 'l', metaKey: true },
    { key: 'Escape', altKey: true }, { key: 'J', ctrlKey: true, shiftKey: true, altKey: true },
    { key: '!', code: 'Digit1', shiftKey: true }, { key: '<', code: 'Comma', shiftKey: true },
    { key: '{', code: 'BracketLeft', ctrlKey: true, shiftKey: true },
  ]) {
    const event = new KeyboardEvent('keydown', { ...options, cancelable: true })
    host.firstElementChild!.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  }
  expect(hits).toEqual(['标点', '标点', '逗号', '空格', '系统键', '系统键', '取消', '上一个', '上档', '上档', '上档'])
})

test('只消费宿主处理的按键，保留组合输入、未匹配的快捷键和子按钮激活', async ({ onTestFinished }) => {
  const host = document.body.appendChild(document.createElement('div'))
  const activate = vi.fn()
  const click = vi.fn()
  const dispose = render(() => (
    <Piv use={keyboard({ shortcuts: { Enter: activate, Escape: () => false } })}>
      <Button onClick={click}>保存</Button>
    </Piv>
  ), host)
  onTestFinished(() => { dispose(); host.remove() })
  const panel = host.firstElementChild as HTMLElement
  const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
  panel.dispatchEvent(enter)
  expect(enter.defaultPrevented).toBe(true)
  expect(activate).toHaveBeenCalledWith({ element: panel, event: enter })
  for (const options of [{ key: 'Escape' }, { key: 'Tab' }, { ctrlKey: true }, { isComposing: true }]) {
    const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, ...options })
    panel.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  }
  const handled = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
  handled.preventDefault()
  panel.dispatchEvent(handled)
  host.querySelector('button')!.focus()
  await userEvent.keyboard('{Enter}')
  expect(click).toHaveBeenCalledOnce()
  expect(activate).toHaveBeenCalledOnce()
})

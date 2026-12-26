/**
 * 独立键盘插件的浏览器行为。
 *
 * 聚焦不同宿主并切换临时按键方案，核对实际收到的动作。
 *
 * 检查未处理的按键和子控件的原生操作是否仍然可用。
 */
import { expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createState, flush, render, slice } from '@/foundation'
import { Button } from '@/components/kits/Button/Button'
import { Piv } from '../../../Piv/Piv'
import { configPlugin } from '../../tools/configPlugin'
import { shortcut, type EventListenerInput } from '@/index'
import { keyboard, type KeyboardController } from './keyboard'
import { ShortcutCounterExample } from './examples/shortcut-counter'

/** 浏览器是否因宿主处理 Ctrl+S 而取消默认行为。 */
function pressSave(element: Element) {
  const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true })
  element.dispatchEvent(event)
  return event.defaultPrevented
}

test('计数器示例仅在保存按钮聚焦时用 Ctrl+S 保存最新计数', async ({ onTestFinished }) => {
  const host = document.body.appendChild(document.createElement('div'))
  const dispose = render(() => <ShortcutCounterExample />, host)
  onTestFinished(() => { dispose(); host.remove() })
  const card = host.querySelector<HTMLElement>('[aria-label="快捷键计数器"]')!
  const button = host.querySelector('button')!
  card.focus()
  await userEvent.keyboard('{ArrowUp}')
  expect(pressSave(card)).toBe(false)
  expect(host.textContent).toContain('尚未保存')
  button.focus()
  expect(pressSave(button)).toBe(true)
  await expect.poll(() => host.textContent).toMatch(/上次保存\s*1$/)
})

test('函数返回数组、数组包含函数和两者组合都能接入宿主动作', async ({ onTestFinished }) => {
  const host = document.body.appendChild(document.createElement('div'))
  const save = vi.fn()
  const dispose = render(() => {
    const extra_ = configPlugin(shortcut, { key: 'escape', action: () => false })
    return <>
      <Button onClick={save} use={p => [shortcut({ key: 'ctrl+s', action: p.onClick }), extra_]}>一</Button>
      <Button onClick={save} use={[extra_, p => shortcut({ key: 'ctrl+s', action: p.onClick })]}>二</Button>
      <Button onClick={save} use={[extra_, p => [shortcut({ key: 'ctrl+s', action: p.onClick })]]}>三</Button>
    </>
  }, host)
  onTestFinished(() => { dispose(); host.remove() })
  for (const button of host.querySelectorAll('button')) {
    button.focus()
    await expect.poll(() => pressSave(button)).toBe(true)
  }
  expect(save).toHaveBeenCalledTimes(3)
})

test('按钮点击和 Ctrl+S 共用当前动作，清空后恢复，监听描述和数组只处理点击', async ({ onTestFinished }) => {
  const host = document.body.appendChild(document.createElement('div'))
  const first = vi.fn()
  const second = vi.fn()
  const clickOnly = vi.fn()
  const action = createState<EventListenerInput<'click'>>(() => first)
  const dispose = render(() => (
    <Button
      onClick={action}
      use={(props) => shortcut({ key: 'ctrl+s', action: props.onClick })}
    >
      保存
    </Button>
  ), host)
  onTestFinished(() => { dispose(); host.remove() })
  const button = host.querySelector('button')!
  button.focus()
  button.click()
  expect(first).toHaveBeenCalledOnce()
  await expect.poll(() => pressSave(button)).toBe(true)
  expect(first).toHaveBeenCalledTimes(2)

  action.set(() => second)
  flush()
  button.click()
  expect(second).toHaveBeenCalledOnce()
  expect(pressSave(button)).toBe(true)
  expect(second).toHaveBeenCalledTimes(2)
  expect(first).toHaveBeenCalledTimes(2)

  action.set(undefined)
  flush()
  button.click()
  expect(pressSave(button)).toBe(false)
  expect(second).toHaveBeenCalledTimes(2)
  for (const listener of [{ callback: clickOnly }, [clickOnly]]) {
    action.set(listener)
    flush()
    button.click()
    expect(pressSave(button)).toBe(false)
  }
  expect(clickOnly).toHaveBeenCalledTimes(2)
  action.set(() => first)
  flush()
  expect(pressSave(button)).toBe(true)
  expect(first).toHaveBeenCalledTimes(3)
})

test('未就绪的快捷键不拦截按键，旧请求晚到和卸载后都不能恢复动作', async ({ onTestFinished }) => {
  const host = document.createElement('div')
  const first = Promise.withResolvers<() => void>()
  const late = Promise.withResolvers<() => void>()
  const save = vi.fn()
  const ignored = vi.fn()
  const current = vi.fn(() => false as const)
  const action = createState(first.promise)
  const dispose = render(() => (
    <Piv {...{ save: action }} use={props => shortcut({ key: 'ctrl+s', action: props.save })} />
  ), host)
  onTestFinished(dispose)
  const element = host.firstElementChild!
  // 等 Props 代理接入后再按键，此时业务动作仍未完成。
  await new Promise(requestAnimationFrame)
  expect(pressSave(element)).toBe(false)
  first.resolve(save)
  await expect.poll(() => pressSave(element)).toBe(true)
  expect(save).toHaveBeenCalledOnce()
  action.set(late.promise)
  flush()
  expect(pressSave(element)).toBe(false)
  const previous = slice(action)
  action.set(() => current)
  flush()
  late.resolve(ignored)
  await previous
  flush()
  expect(pressSave(element)).toBe(false)
  expect(current).toHaveBeenCalledOnce()
  expect(save).toHaveBeenCalledOnce()
  expect(ignored).not.toHaveBeenCalled()
  dispose()
  expect(pressSave(element)).toBe(false)
  expect(current).toHaveBeenCalledOnce()
})

test('动作来源失败后旧绑定不能继续拦截按键，来源仍交付原始错误', async ({ onTestFinished }) => {
  const host = document.createElement('div')
  const save = vi.fn()
  const action = createState(() => save)
  const dispose = render(() => <Piv use={shortcut({ key: 'ctrl+s', action })} />, host)
  onTestFinished(dispose)
  const element = host.firstElementChild!
  expect(pressSave(element)).toBe(true)
  const failure = new Error('无法取得保存动作')
  action.set(Promise.reject(failure))
  flush()
  await expect(slice(action)).rejects.toBe(failure)
  flush()
  expect(pressSave(element)).toBe(false)
  expect(save).toHaveBeenCalledOnce()
})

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
  const replacement = vi.fn()
  const primary = createState(() => close)
  const cancel = vi.fn()
  const confirm = vi.fn()
  const other = vi.fn()
  let controller!: KeyboardController
  const dispose = render(() => {
    const keyboard_ = configPlugin(keyboard, { stack: true, shortcuts: { Escape: primary } })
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
  primary.set(() => replacement)
  flush()
  await userEvent.keyboard('{Escape}{Enter}')
  expect(confirm).toHaveBeenCalledOnce()
  expect(cancel).not.toHaveBeenCalled()
  expect(close).not.toHaveBeenCalled()
  expect(replacement).not.toHaveBeenCalled()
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
  expect(close).not.toHaveBeenCalled()
  expect(replacement).toHaveBeenCalledOnce()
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

/**
 * 独立键盘插件的浏览器行为。
 *
 * 逐次核对同键插件的调用次序、临时方案和按键取消结果。
 *
 * 检查未处理的按键和子控件的原生操作是否仍然可用。
 */
import { expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createState, flush, render, slice, val } from '@/foundation'
import { Button } from '@/components/kits/Button/Button'
import { Piv } from '../../../Piv/Piv'
import { configPlugin } from '../../tools/configPlugin'
import { shortcut, type EventListenerInput } from '@/index'
import { keyboard, type KeyboardAction, type KeyboardController } from './keyboard'
import { ShortcutCounterExample } from './examples/shortcut-counter'

/**
 * 向宿主发送一次可取消的 Ctrl+S。
 * @param element - 接收按键的宿主
 * @returns 默认行为是否已被同步取消
 */
function pressSave(element: Element) {
  const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true })
  element.dispatchEvent(event)
  return event.defaultPrevented
}

test('同位置替换首个快捷键后仍先执行新动作，旧的一次性监听不会恢复', ({ onTestFinished }) => {
  const host = document.body.appendChild(document.createElement('div'))
  const order = createState<'原保存优先' | '新保存优先' | '草稿优先'>('原保存优先')
  const calls: string[] = []
  const notify = vi.fn()
  const dispose = render(() => {
    const original_ = configPlugin(shortcut, { key: 'ctrl+s', action: () => { calls.push('原保存') } })
    const replacement_ = configPlugin(shortcut, { key: 'ctrl+s', action: () => { calls.push('新保存') } })
    const draft_ = configPlugin(keyboard, { shortcuts: { 'Ctrl+S': () => { calls.push('草稿') } } })
    return (
      <Button
        use={val(order) === '草稿优先'
          ? [draft_, replacement_]
          : [val(order) === '原保存优先' ? original_ : replacement_, draft_]}
        on={{ keydown: { once: true, callback: notify } }}
      >
        保存
      </Button>
    )
  }, host)
  onTestFinished(() => { dispose(); host.remove() })
  const button = host.querySelector('button')!
  button.focus()
  expect(pressSave(button)).toBe(true)
  expect(calls).toEqual(['原保存'])
  order.set('新保存优先')
  flush()
  expect(pressSave(button)).toBe(true)
  expect(calls).toEqual(['原保存', '新保存'])
  order.set('草稿优先')
  flush()
  expect(pressSave(button)).toBe(true)
  expect(calls).toEqual(['原保存', '新保存', '草稿'])
  const names = button.dataset.plugin!.split(' ')
  expect(names.filter(name => name === 'keyboard')).toHaveLength(1)
  expect(names.filter(name => name === 'shortcut')).toHaveLength(1)
  expect(notify).toHaveBeenCalledOnce()
})

test('按钮按声明顺序尝试同键插件，更新点击动作不重建配置或重挂键盘监听', async ({ onTestFinished }) => {
  const host = document.body.appendChild(document.createElement('div'))
  const calls: string[] = []
  const save = createState<EventListenerInput<'click'>>(() => () => { calls.push('保存') })
  let builds = 0
  const dispose = render(() => (
    <Button
      onClick={save}
      use={props => {
        builds++
        return [
          shortcut({ key: 'ctrl+s', action: props.onClick }),
          [keyboard({ shortcuts: { 'Ctrl+S': () => { calls.push('草稿') } } })],
        ]
      }}
    >
      保存
    </Button>
  ), host)
  onTestFinished(() => { dispose(); host.remove() })
  const button = host.querySelector('button')!
  button.focus()
  await new Promise(requestAnimationFrame)
  const register = vi.spyOn(button, 'addEventListener')
  onTestFinished(() => { register.mockRestore() })
  expect(pressSave(button)).toBe(true)
  expect(calls.splice(0)).toEqual(['保存'])
  save.set(() => () => { calls.push('另存') })
  flush()
  button.click()
  expect(calls.splice(0)).toEqual(['另存'])
  expect(pressSave(button)).toBe(true)
  expect(calls.splice(0)).toEqual(['另存'])
  save.set(undefined)
  flush()
  button.click()
  expect(calls).toEqual([])
  expect(pressSave(button)).toBe(true)
  expect(calls).toEqual(['草稿'])
  expect(builds).toBe(1)
  expect(register.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(0)
})

test('同键动作按声明先后尝试，后项先就绪也不会抢占首项', async ({ onTestFinished }) => {
  const host = document.body.appendChild(document.createElement('div'))
  const calls: string[] = []
  const first = Promise.withResolvers<KeyboardAction>()
  const second = Promise.withResolvers<KeyboardAction>()
  const primary = createState(first.promise)
  const fallback = createState(second.promise)
  const dispose = render(() => (
    <Piv use={[
      shortcut({ key: 'ctrl+s', action: primary }),
      shortcut({ key: 'Ctrl+S', action: fallback }),
    ]} />
  ), host)
  onTestFinished(() => { dispose(); host.remove() })
  const panel = host.firstElementChild as HTMLElement
  panel.focus()
  expect(pressSave(panel)).toBe(false)
  second.resolve(() => { calls.push('草稿') })
  await new Promise(requestAnimationFrame)
  expect(pressSave(panel)).toBe(true)
  expect(calls.splice(0)).toEqual(['草稿'])
  first.resolve(() => { calls.push('保存') })
  await new Promise(requestAnimationFrame)
  expect(pressSave(panel)).toBe(true)
  expect(calls.splice(0)).toEqual(['保存'])

  primary.set((): KeyboardAction => () => { calls.push('放行'); return false })
  flush()
  expect(pressSave(panel)).toBe(true)
  expect(calls.splice(0)).toEqual(['放行', '草稿'])
  fallback.set((): KeyboardAction => () => { calls.push('草稿放行'); return false })
  flush()
  expect(pressSave(panel)).toBe(false)
  expect(calls.splice(0)).toEqual(['放行', '草稿放行'])
  primary.set((): KeyboardAction => ({ event }) => {
    calls.push('自行取消')
    event.preventDefault()
    return false
  })
  flush()
  expect(pressSave(panel)).toBe(true)
  expect(calls).toEqual(['自行取消'])
})

test('同一方案中等价键名以后写入的来源为准，清空后不恢复被覆盖的动作', ({ onTestFinished }) => {
  const host = document.createElement('div')
  const save = vi.fn()
  const draft = vi.fn()
  const current = createState<KeyboardAction | undefined>(() => draft)
  const dispose = render(() => (
    <Piv use={keyboard({ shortcuts: {
      'alt+ctrl+s': save,
      'Ctrl+Alt+S': current,
      'CTRL+ALT+S': undefined,
    } })} />
  ), host)
  onTestFinished(dispose)
  const panel = host.firstElementChild!
  /**
   * 向当前面板发送 Ctrl+Alt+S。
   * @param shiftKey - 是否额外按下 Shift，用于验证修饰键精确匹配
   * @returns 默认行为是否已被同步取消
   */
  function press(shiftKey = false) {
    const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, altKey: true, shiftKey, cancelable: true })
    panel.dispatchEvent(event)
    return event.defaultPrevented
  }
  expect(press(true)).toBe(false)
  expect(press()).toBe(true)
  expect(draft).toHaveBeenCalledOnce()
  current.set(undefined)
  flush()
  expect(press()).toBe(false)
  expect(save).not.toHaveBeenCalled()
  expect(draft).toHaveBeenCalledOnce()
})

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
  expect(element.getAttribute('data-plugin')!.split(' ').sort()).toEqual(['keyboard', 'shortcut'])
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
  const dismiss = vi.fn()
  const other = vi.fn()
  let controller!: KeyboardController
  const dispose = render(() => {
    const keyboard_ = configPlugin(keyboard, { stack: true, shortcuts: { Escape: primary } })
    controller = keyboard_.controller
    return <>
      <Piv use={[keyboard_, shortcut({ key: 'esc', action: dismiss })]} />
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
  expect(dismiss).toHaveBeenCalledOnce()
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
  expect(dismiss).toHaveBeenCalledOnce()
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

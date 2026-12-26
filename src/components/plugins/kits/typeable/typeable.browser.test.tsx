/** 验证文本交付、真实节点接入、键盘取消与各实例状态隔离。 */
import { afterEach, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createState, flush, render, Show, val } from '@/foundation'
import { Piv } from '../../../Piv/Piv'
import { configPlugin } from '../../tools/configPlugin'
import { typeable, type TypeableController } from './typeable'

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

test.each([false, true])('输入与多行输入、键盘取消及实例隔离保留，$headless：%s', async $headless => {
  const values: string[] = []
  let first!: TypeableController<HTMLInputElement>
  let second!: TypeableController<HTMLTextAreaElement>
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => {
    const { plugin: typeable_, controller: inputController } = configPlugin(typeable, {
      $headless,
      onInput: (text, { element }) => values.push(`${element.tagName}:${text}`),
      onKeyDown: ({ event }) => {
        if (event.key === 'Enter') event.preventDefault()
      },
    })
    const { plugin: multilineTypeable_, controller: multilineController } = configPlugin(typeable<HTMLTextAreaElement>, {
      $headless,
      onInput: (text, { element }) => values.push(`${element.tagName}:${text}`),
    })
    first = inputController
    second = multilineController
    return <><Piv as="input" use={typeable_} /><Piv as="textarea" use={multilineTypeable_} /></>
  }, host)
  const input = host.querySelector('input')!
  const textarea = host.querySelector('textarea')!
  expect(val(first.element)).toBe(input)
  expect(val(second.element)).toBe(textarea)
  input.value = '12'
  input.dispatchEvent(new InputEvent('input', { bubbles: true }))
  textarea.value = '第一行\n第二行'
  textarea.dispatchEvent(new InputEvent('input', { bubbles: true }))
  expect(values).toEqual(['INPUT:12', 'TEXTAREA:第一行\n第二行'])
  const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
  expect(input.dispatchEvent(enter)).toBe(false)
  expect(enter.defaultPrevented).toBe(true)
  const arrow = new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true })
  expect(input.dispatchEvent(arrow)).toBe(true)
  input.focus()
  expect(val(first.focused)).toBe(true)
  expect(val(second.focused)).toBe(false)
  textarea.focus()
  expect(val(first.focused)).toBe(false)
  expect(val(second.focused)).toBe(true)
  input.focus()
  input.setSelectionRange(input.value.length, input.value.length)
  await userEvent.keyboard('3')
  expect(input.value).toBe('123')
  expect(values.at(-1)).toBe('INPUT:123')
})

test('节点分支退出时清空节点，能力本身仍由外层作用域持有', () => {
  const visible = createState(true)
  const host = document.body.appendChild(document.createElement('div'))
  let controller!: TypeableController<HTMLInputElement>
  dispose = render(() => {
    const { plugin: typeable_, controller: inputController } = configPlugin(typeable)
    controller = inputController
    return <Show when={visible}><Piv as="input" use={typeable_} /></Show>
  }, host)
  expect(val(controller.element)).toBe(host.querySelector('input'))
  visible.set(false)
  flush()
  expect(host.querySelector('input')).toBeNull()
  expect(val(controller.element)).toBeUndefined()
})

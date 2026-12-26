/** 文本输入插件接入后仍保留多行值来源与业务输入通知。 */
import { afterEach, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import '@/css/uikit-root.css'
import { createState, flush, render } from '@/foundation'
import { UIKitRoot } from '../UIKitRoot/UIKitRoot'
import { TextArea } from './TextArea'

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

test('编辑区显示文本光标和键盘焦点轮廓，禁用后显示禁止光标', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const disabled = createState(false)
  dispose = render(() => <UIKitRoot><TextArea value="" disabled={disabled} /></UIKitRoot>, host)
  const textarea = host.querySelector('textarea')!
  const css = getComputedStyle(textarea)
  expect(css.cursor).toBe('text')
  expect(css.outlineStyle).toBe('none')
  await userEvent.tab()
  expect(document.activeElement).toBe(textarea)
  expect(css.outlineStyle).toBe('solid')
  expect(css.outlineOffset).toBe('2px')
  disabled.set(true)
  flush()
  expect(css.cursor).toBe('not-allowed')
})

test('多行文本来源持续更新，编辑后的原文交给组件调用者', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const value = createState('初始\n文本')
  const edits: string[] = []
  dispose = render(() => <TextArea value={value} onInput={text => edits.push(text)} />, host)
  const textarea = host.querySelector('textarea')!
  expect(textarea.value).toBe('初始\n文本')
  value.set('外部更新')
  flush()
  expect(textarea.value).toBe('外部更新')
  textarea.value = '编辑\n原文'
  textarea.dispatchEvent(new InputEvent('input', { bubbles: true }))
  expect(edits).toEqual(['编辑\n原文'])
})

/** 文本输入插件接入后仍保留多行值来源与业务输入通知。 */
import { afterEach, expect, test } from 'vitest'
import '@/css/all-base.css'
import '@/style-system/pieces/native-controls.style'
import '@/style-system/pieces/document.style'
import { createState, flush, render } from '@/foundation'
import { TextArea } from './TextArea'

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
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

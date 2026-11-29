/** 文档可见与焦点状态的独立事实、业务组合及作用域释放验收。 */
import { afterEach, expect, test } from 'vitest'
import { createEffect, flush, render, state, val, type State } from '@/foundation'
import { useDocumentFocus } from '@/capabilities/browser/document/focus/hook'
import { useDocumentVisibility } from './hook'

let dispose: (() => void) | undefined

afterEach(() => {
  dispose?.()
  dispose = undefined
  Reflect.deleteProperty(document, 'visibilityState')
  Reflect.deleteProperty(document, 'hasFocus')
  document.body.replaceChildren()
})

test('可见与焦点独立更新，组合同值不重复通知，卸载后停止跟随', async () => {
  let nativeVisibility: DocumentVisibilityState = 'visible'
  let nativeFocus = true
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => nativeVisibility })
  Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => nativeFocus })
  let visibility!: State<DocumentVisibilityState>
  let focused!: State<boolean>
  const changes: boolean[] = []

  /** 测试组件仅组合两种浏览器事实，不把刷新业务放进 hook。 */
  function Observer() {
    visibility = useDocumentVisibility()
    focused = useDocumentFocus()
    const active = state(() => val(visibility) === 'visible' && val(focused))
    createEffect(active, value => { changes.push(value) })
    return null
  }

  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(Observer, host)
  await Promise.resolve()
  flush()
  expect(changes).toEqual([true])
  nativeFocus = false
  window.dispatchEvent(new Event('blur'))
  flush()
  expect(val(visibility)).toBe('visible')
  expect(val(focused)).toBe(false)
  nativeVisibility = 'hidden'
  document.dispatchEvent(new Event('visibilitychange'))
  flush()
  nativeVisibility = 'visible'
  document.dispatchEvent(new Event('visibilitychange'))
  flush()
  nativeFocus = true
  window.dispatchEvent(new Event('focus'))
  flush()
  document.dispatchEvent(new Event('visibilitychange'))
  window.dispatchEvent(new Event('focus'))
  flush()
  expect(changes).toEqual([true, false, true])
  dispose()
  dispose = undefined
  nativeVisibility = 'hidden'
  nativeFocus = false
  document.dispatchEvent(new Event('visibilitychange'))
  window.dispatchEvent(new Event('blur'))
  flush()
  expect(val(visibility)).toBe('visible')
  expect(val(focused)).toBe(true)
  expect(changes).toEqual([true, false, true])
})

test('构造时隐藏则保持非活跃，只有可见且聚焦才恢复', async () => {
  let nativeVisibility: DocumentVisibilityState = 'hidden'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => nativeVisibility })
  Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => true })
  const changes: boolean[] = []
  function Observer() {
    const visibility = useDocumentVisibility()
    const focused = useDocumentFocus()
    createEffect(() => val(visibility) === 'visible' && val(focused), active => { changes.push(active) })
    return null
  }
  dispose = render(Observer, document.body.appendChild(document.createElement('main')))
  await Promise.resolve()
  flush()
  window.dispatchEvent(new Event('focus'))
  flush()
  expect(changes).toEqual([false])
  nativeVisibility = 'visible'
  document.dispatchEvent(new Event('visibilitychange'))
  flush()
  expect(changes).toEqual([false, true])
})

/** 焦点任务与原生事件时序必须可被输入和容器能力共同复用。 */
import { afterEach, expect, test } from 'vitest'
import { render, val } from '@/foundation'
import { Piv } from '../../../Piv/Piv'
import { focusable, type FocusableController } from './focusable'

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

test('等待挂载的真实焦点任务与原生失焦保留各自的业务通知时序', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  let controller!: FocusableController
  const notifications: string[] = []
  let pending!: ReturnType<FocusableController['focus']>
  dispose = render(() => {
    const { plugin: letFocusable, controller: focusController } = focusable({
      onFocus: () => notifications.push(`聚焦:${val(controller.focused)}`),
      onBlur: () => notifications.push(`失焦:${val(controller.focused)}`),
    })
    controller = focusController
    pending = controller.focus()
    return <Piv as="input" is={letFocusable} />
  }, host)
  const input = host.querySelector('input')!
  expect(await pending.result).toBe(true)
  expect(document.activeElement).toBe(input)
  expect(notifications).toEqual(['聚焦:true'])

  input.blur()
  expect(notifications).toEqual(['聚焦:true', '失焦:true'])
  expect(val(controller.focused)).toBe(false)

  await controller.focus().result
  expect(await controller.blur().result).toBe(true)
  expect(notifications.slice(-2)).toEqual(['聚焦:true', '失焦:false'])
  expect(document.activeElement).not.toBe(input)
})

test('后代焦点只进入显式选择容器语义的实例', () => {
  let container!: FocusableController
  let self!: FocusableController
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => {
    const { plugin: letWithinFocusable, controller: withinController } = focusable({ includeChildren: true })
    const { plugin: letOwnFocusable, controller: ownController } = focusable()
    container = withinController
    self = ownController
    return <><Piv is={letWithinFocusable}><Piv as="input" /></Piv><Piv is={letOwnFocusable}><Piv as="input" /></Piv></>
  }, host)
  const [first, second] = host.querySelectorAll('input')
  first.focus()
  expect(val(container.focused)).toBe(true)
  expect(val(self.focused)).toBe(false)
  second.focus()
  expect(val(container.focused)).toBe(false)
  expect(val(self.focused)).toBe(false)
})

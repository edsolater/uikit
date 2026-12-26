/**
 * 有序导航的宿主接入和跨层返回测试。
 *
 * 通过公开控制器移动，核对宿主显示和控制器读数。
 *
 * 确认列表重排或清空后，返回路径仍按实际成员解析。
 */
import { expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createRoot, createState, flush, render, val } from '@/foundation'
import { Piv } from '../../../Piv/Piv'
import { configPlugin } from '../../tools/configPlugin'
import { navigation, type NavigationController } from './navigation'

test('键盘和控制器共用位置，逐层返回后恢复原项，移出焦点后停止响应', async ({ onTestFinished }) => {
  const host = document.body.appendChild(document.createElement('div'))
  const children: Record<string, string[]> = { 江苏: ['南京', '苏州'], 苏州: ['虎丘', '平江路'] }
  let controller!: NavigationController<string>
  const dispose = render(() => {
    const navigation_ = configPlugin(navigation<string>, {
      items: ['浙江', '江苏', '福建'],
      getChildren: place => children[place],
      loop: true,
    })
    controller = navigation_.controller
    return <>
      <Piv use={navigation_}>{controller.current}</Piv>
      <Piv htmlProps={{ tabIndex: 0 }}>外部</Piv>
    </>
  }, host)
  onTestFinished(() => { dispose(); host.remove() })
  const panel = host.firstElementChild as HTMLElement
  panel.focus()
  await userEvent.keyboard('{ArrowLeft}')
  expect(val(controller.current)).toBe('福建')
  await userEvent.keyboard('{Home}{ArrowRight}{Enter}')
  expect(val(controller.current)).toBe('南京')
  controller.next()
  await userEvent.keyboard('{Enter}{End}')
  expect(panel.textContent).toBe('平江路')
  await userEvent.keyboard('{Enter}{Escape}')
  expect(val(controller.current)).toBe('苏州')
  await userEvent.keyboard('{Escape}')
  expect(val(controller.current)).toBe('江苏')
  expect(document.activeElement).toBe(panel)
  await userEvent.keyboard('{Tab}{ArrowDown}')
  expect(document.activeElement).toBe(host.lastElementChild)
  expect(val(controller.current)).toBe('江苏')
})

test('关闭栈后只在同层移动，进退操作不查找子层也不消费按键', async ({ onTestFinished }) => {
  const host = document.body.appendChild(document.createElement('div'))
  const getChildren = vi.fn(() => ['子层'])
  let controller!: NavigationController<string>
  const dispose = render(() => {
    const navigation_ = configPlugin(navigation, { items: ['甲', '乙'], stack: false, getChildren })
    controller = navigation_.controller
    return <Piv use={navigation_}>{controller.current}</Piv>
  }, host)
  onTestFinished(() => { dispose(); host.remove() })
  const panel = host.firstElementChild as HTMLElement
  panel.focus()
  await userEvent.keyboard('{ArrowDown}{ArrowUp}{ArrowRight}')
  expect(panel.textContent).toBe('乙')
  for (const key of ['Enter', 'Escape']) {
    const event = new KeyboardEvent('keydown', { key, cancelable: true })
    panel.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  }
  controller.enter()
  controller.enter(['子层'])
  controller.back()
  expect(getChildren).not.toHaveBeenCalled()
  expect(val(controller.current)).toBe('乙')
})

test('宿主跟随导航位置，默认停在边界，跳转到不存在的成员时保持原位', ({ onTestFinished }) => {
  const host = document.createElement('div')
  let navigationController!: NavigationController<number>
  const dispose = render(() => {
    const { plugin: navigation_, controller } = configPlugin(navigation, { items: [0, 5, 8] })
    navigationController = controller
    return <Piv use={navigation_} htmlProps={{ 'data-index': controller.currentIndex }}>{controller.current}</Piv>
  }, host)
  onTestFinished(dispose)
  expect(host.querySelector('[data-plugin~="navigation"]')?.textContent).toBe('0')
  navigationController.previous()
  expect(val(navigationController.currentIndex)).toBe(0)
  navigationController.last()
  navigationController.next()
  navigationController.goTo(10)
  flush()
  expect(host.textContent).toBe('8')
  navigationController.first()
  navigationController.next()
  flush()
  expect(host.textContent).toBe('5')
  expect(host.firstElementChild?.getAttribute('data-index')).toBe('1')
  navigationController.previous()
  flush()
  expect(host.textContent).toBe('0')
})

test('多层导航逐层返回，父层重排后找回同一成员，移除目标时回到首项', ({ onTestFinished }) => {
  const root = createState(['甲', '乙', '丙'])
  const children = createState(['一', '二'])
  const navigationController = createRoot(dispose => {
    onTestFinished(dispose)
    return configPlugin(navigation, { items: root, loop: true }).controller
  })
  navigationController.goTo('乙')
  navigationController.enter(children)
  navigationController.previous()
  expect(val(navigationController.current)).toBe('二')
  navigationController.next()
  expect(val(navigationController.current)).toBe('一')
  navigationController.enter([])
  navigationController.next()
  expect(val(navigationController.current)).toBeUndefined()
  expect(val(navigationController.currentIndex)).toBeUndefined()
  root.set(['丙', '甲', '乙'])
  children.set(['二'])
  navigationController.back()
  expect(val(navigationController.items)).toEqual(['二'])
  expect(val(navigationController.current)).toBe('二')
  navigationController.back()
  expect(val(navigationController.currentIndex)).toBe(2)
  navigationController.back()
  expect(val(navigationController.current)).toBe('乙')
  root.set([])
  expect(val(navigationController.current)).toBeUndefined()
  root.set(['丁'])
  expect(val(navigationController.current)).toBe('丁')
})

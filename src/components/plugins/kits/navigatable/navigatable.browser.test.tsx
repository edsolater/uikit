/**
 * 有序导航的宿主接入和跨层返回测试。
 *
 * 通过公开控制器移动，核对宿主显示和控制器读数。
 *
 * 确认列表重排或清空后，返回路径仍按实际成员解析。
 */
import { expect, test } from 'vitest'
import { createRoot, createState, flush, render, val } from '@/foundation'
import { Piv } from '../../../Piv/Piv'
import { usePlugin } from '../../tools/usePlugin'
import { letNavigatable, type NavigatableController } from './navigatable'

test('宿主跟随导航位置，默认停在边界，跳转到不存在的成员时保持原位', ({ onTestFinished }) => {
  const host = document.createElement('div')
  let navigation!: NavigatableController<number>
  const dispose = render(() => {
    const { plugin: letNavigatable_, controller } = usePlugin(letNavigatable, { items: [0, 5, 8] })
    navigation = controller
    return <Piv use={letNavigatable_} htmlProps={{ 'data-index': controller.currentIndex }}>{controller.current}</Piv>
  }, host)
  onTestFinished(dispose)
  expect(host.querySelector('[data-plugin~="navigatable"]')?.textContent).toBe('0')
  navigation.previous()
  expect(val(navigation.currentIndex)).toBe(0)
  navigation.last()
  navigation.next()
  navigation.goTo(10)
  flush()
  expect(host.textContent).toBe('8')
  navigation.first()
  navigation.next()
  flush()
  expect(host.textContent).toBe('5')
  expect(host.firstElementChild?.getAttribute('data-index')).toBe('1')
  navigation.previous()
  flush()
  expect(host.textContent).toBe('0')
})

test('多层导航逐层返回，父层重排后找回同一成员，移除目标时回到首项', ({ onTestFinished }) => {
  const root = createState(['甲', '乙', '丙'])
  const children = createState(['一', '二'])
  const navigation = createRoot(dispose => {
    onTestFinished(dispose)
    return letNavigatable({ items: root, loop: true }).controller
  })
  navigation.goTo('乙')
  navigation.enter(children)
  navigation.previous()
  expect(val(navigation.current)).toBe('二')
  navigation.next()
  expect(val(navigation.current)).toBe('一')
  navigation.enter([])
  navigation.next()
  expect(val(navigation.current)).toBeUndefined()
  expect(val(navigation.currentIndex)).toBeUndefined()
  root.set(['丙', '甲', '乙'])
  children.set(['二'])
  navigation.back()
  expect(val(navigation.items)).toEqual(['二'])
  expect(val(navigation.current)).toBe('二')
  navigation.back()
  expect(val(navigation.currentIndex)).toBe(2)
  navigation.back()
  expect(val(navigation.current)).toBe('乙')
  root.set([])
  expect(val(navigation.current)).toBeUndefined()
  root.set(['丁'])
  expect(val(navigation.current)).toBe('丁')
})

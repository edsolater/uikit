/**
 * Group 的区域身份与存在条件验证。
 *
 * 检查首次延迟、节点复用、用途说明和输入边界的实际结果。
 *
 * 让轻量区域继续复用 Piv，而不增加独立的显隐生命周期。
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createState, flush, onCleanup, render } from '@/foundation'
import { cssRoot } from '@/style-system'
import { componentBoundaries } from '../../tools/ComponentIdentityMarker/ComponentIdentityMarker'
import { Group } from './Group'
import { NamedRegionExample } from './examples/named-region'
import '@/css/all-base.css'

/** 当前渲染实例的退出入口。 */
let dispose: (() => void) | undefined

/** 每项测试独立挂载的区域。 */
let host: HTMLElement

/** 当前样式系统的实际挂载点。 */
let style: HTMLStyleElement

beforeEach(() => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
})

afterEach(() => {
  dispose?.()
  dispose = undefined
  host.remove()
  style.remove()
})

test('区域首次隐藏不创建子内容，恢复复用节点与输入状态，最终卸载才清理', () => {
  /** 同一存在条件跨越首次创建与后续复用。 */
  const visible = createState(false)
  /** 区域用途持续更新到结构查看和无障碍名称。 */
  const label = createState('研究编辑区域')
  /** 子内容构造和退出次数用于辨认重复生命周期。 */
  let initialized = 0, cleaned = 0
  /**
   * 用输入状态和退出行为观察区域是否复用同一份子内容。
   */
  function Editor() {
    initialized += 1
    onCleanup(() => { cleaned += 1 })
    return <input aria-label="备注" />
  }
  dispose = render(() => <Group label={label} if={visible}><Editor /></Group>, host)
  expect(host.firstElementChild).toBeNull()
  expect(initialized).toBe(0)
  /** 结构查看仍能说明尚未出现的区域负责什么。 */
  const boundary = [...componentBoundaries].find(value => value.componentName === 'Group')!
  expect(boundary.readLabel()).toBe('研究编辑区域')
  visible.set(true)
  flush()
  /** 首次建立的区域及输入应跨越后续显隐。 */
  const region = host.querySelector<HTMLElement>('[role="group"]')!
  const input = region.querySelector('input')!
  input.value = '保留的草稿'
  expect(initialized).toBe(1)
  expect(region.getAttribute('aria-label')).toBe('研究编辑区域')
  label.set('新的区域说明')
  flush()
  expect(region.getAttribute('aria-label')).toBe('新的区域说明')
  expect(boundary.readLabel()).toBe('新的区域说明')
  visible.set(false)
  flush()
  expect(region.isConnected).toBe(false)
  expect(cleaned).toBe(0)
  visible.set(true)
  flush()
  expect(host.querySelector('[role="group"]')).toBe(region)
  expect(region.querySelector('input')).toBe(input)
  expect(input.value).toBe('保留的草稿')
  expect(initialized).toBe(1)
  dispose()
  dispose = undefined
  expect(cleaned).toBe(1)
  expect(componentBoundaries.has(boundary)).toBe(false)
})

test('省略条件显示、显式空条件隐藏，区域不转交额外节点行为和样式', () => {
  /** 非法额外输入即使经外部对象带入，也不会被转交给真实节点。 */
  const click = vi.fn()
  const supplied = { label: '默认区域', onClick: click, on: { click }, style: { padding: '99px' }, htmlProps: { role: 'button', title: '不应出现' } }
  dispose = render(() => <>
    <Group {...supplied}>内容</Group>
    <Group label="空条件区域" if={undefined}>隐藏内容</Group>
    <Group label="假条件区域" if={false}>隐藏内容</Group>
  </>, host)
  /** 只有未声明条件的区域产生一个真实根。 */
  const regions = host.querySelectorAll<HTMLElement>('[role="group"]')
  expect(regions.length).toBe(1)
  const region = regions[0]!
  expect(region.textContent).toBe('内容')
  expect(region.hasAttribute('title')).toBe(false)
  expect(getComputedStyle(region).padding).toBe('0px')
  expect(getComputedStyle(region).isolation).toBe('isolate')
  expect(getComputedStyle(region).getPropertyValue('margin-trim')).toBe('block')
  expect(getComputedStyle(region).containerType).toBe('normal')
  expect(getComputedStyle(region).contentVisibility).toBe('visible')
  region.click()
  expect(click).not.toHaveBeenCalled()
})

test('公开示例把区域切换动作留在外部，重新进入区域仍保留编辑内容', async () => {
  dispose = render(() => <NamedRegionExample />, host)
  expect(host.querySelector('[role="group"]')).toBeNull()
  /** 示例唯一操作只负责改变整片区域的存在条件。 */
  const toggle = host.querySelector('button')!
  await userEvent.click(toggle)
  const input = host.querySelector('input')!
  await userEvent.fill(input, '区域中的草稿')
  await userEvent.click(toggle)
  expect(host.querySelector('[role="group"]')).toBeNull()
  await userEvent.click(toggle)
  expect(host.querySelector('input')).toBe(input)
  expect(input.value).toBe('区域中的草稿')
})

/** 使用真实 DOM 验证受控标签的内容交接、焦点及缺省关联。 */
import { createState, flush, render, val } from '@/foundation'
import { afterEach, expect, test, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { Tab } from '../Tab/Tab'
import { UIKitRoot } from '../UIKitRoot/UIKitRoot'
import { Tabs } from './Tabs'
import type { TabsController } from './Tabs.prop'

let dispose: (() => void) | undefined

afterEach(() => {
  dispose?.()
  document.body.replaceChildren()
})

test('面板工厂替换后当前面板立即使用新函数', () => {
  const host = document.body.appendChild(document.createElement('main'))
  const factory = createState(() => (value: string) => '旧' + value)
  let controller!: TabsController<string>
  dispose = render(() => (
    <Tabs label="视图" items={[{ value: 'a', label: '甲' }]} value="a" onChange={() => {}}
      ref={current => { controller = current }}>
      {factory}
    </Tabs>
  ), host)
  expect(host.querySelector('[role="tabpanel"]')?.textContent).toBe('旧a')
  factory.set(() => value => '新' + value)
  flush()
  expect(host.querySelector('[role="tabpanel"]')?.textContent).toBe('新a')
  controller.props('children').set(() => value => '替换' + value)
  flush()
  expect(val(factory)('b')).toBe('替换b')
  expect(host.querySelector('[role="tabpanel"]')?.textContent).toBe('替换a')
})

test('方向键只移动焦点，确认后挂载新面板，并支持外部选择更新', async () => {
  const items = [
    { value: 'one', label: '第一项' },
    { value: 'two', label: '第二项', disabled: true },
    { value: 'three', label: '第三项' },
  ] as const
  type Value = typeof items[number]['value']
  const value = createState<Value>('one')
  const change = vi.fn((selected: Value) => { value.set(selected) })
  const panel = vi.fn((selected: Value) => <span>{selected} 内容</span>)
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => (
    <UIKitRoot>
      <Tabs label="测试组" items={items} value={val(value)} onChange={change}>{panel}</Tabs>
    </UIKitRoot>
  ), host)

  const tablist = page.getByRole('tablist', { name: '测试组' })
  const first = tablist.getByRole('tab', { name: '第一项' })
  const third = tablist.getByRole('tab', { name: '第三项' })
  expect(first.element().tagName).toBe('DIV')
  await expect.element(first).not.toHaveAttribute('type')
  await expect.element(first).toHaveAttribute('aria-selected', 'true')
  await expect.element(first).toHaveAttribute('tabindex', '0')
  await expect.element(third).toHaveAttribute('tabindex', '-1')
  const disabledTab = tablist.getByRole('tab', { name: '第二项' })
  await expect.element(disabledTab).toHaveAttribute('aria-disabled', 'true')
  await expect.element(disabledTab).toHaveAttribute('tabindex', '-1')
  const disabledElement = disabledTab.element() as HTMLElement
  disabledElement.click()
  expect(change).not.toHaveBeenCalled()
  await expect.element(page.getByRole('tabpanel', { name: '第一项' })).toHaveTextContent('one 内容')
  expect(panel.mock.calls).toEqual([['one']])

  await userEvent.tab()
  await expect.element(first).toHaveFocus()
  await userEvent.keyboard('{ArrowRight}')
  await expect.element(third).toHaveFocus()
  await expect.element(first).toHaveAttribute('tabindex', '-1')
  await expect.element(third).toHaveAttribute('tabindex', '0')
  await expect.element(first).toHaveAttribute('aria-selected', 'true')
  expect(change).not.toHaveBeenCalled()

  await userEvent.keyboard('{Home}')
  await expect.element(first).toHaveFocus()
  await userEvent.keyboard('{ArrowLeft}')
  await expect.element(third).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  expect(change.mock.calls).toEqual([['three']])
  await expect.element(third).toHaveAttribute('aria-selected', 'true')
  await expect.element(page.getByRole('tabpanel', { name: '第三项' })).toHaveTextContent('three 内容')
  expect(panel.mock.calls).toEqual([['one'], ['three']])
  expect(host.textContent).not.toContain('one 内容')

  value.set('one')
  flush()
  await expect.element(first).toHaveAttribute('aria-selected', 'true')
  await expect.element(page.getByRole('tabpanel', { name: '第一项' })).toHaveTextContent('one 内容')
  expect(change).toHaveBeenCalledTimes(1)

  await userEvent.tab()
  await expect.element(page.getByRole('tabpanel', { name: '第一项' })).toHaveFocus()
  await expect.element(first).toHaveAttribute('tabindex', '0')
  await expect.element(third).toHaveAttribute('tabindex', '-1')
  await userEvent.tab({ shift: true })
  await expect.element(first).toHaveFocus()
  await userEvent.keyboard('{End} ')
  expect(change.mock.calls).toEqual([['three'], ['three']])
  await first.click()
  expect(change.mock.calls).toEqual([['three'], ['three'], ['one']])
})

test('默认宿主的空格键只激活一次且不滚动，禁用后各激活入口均不选择', async () => {
  const disabled = createState(false)
  const select = vi.fn()
  const host = document.body.appendChild(document.createElement('main'))
  host.style.minHeight = '200vh'
  dispose = render(() => (
    <UIKitRoot>
      <Tab selected={false} disabled={disabled} panelId="panel" onSelect={select}>概况</Tab>
    </UIKitRoot>
  ), host)

  const tab = page.getByRole('tab', { name: '概况' }).element() as HTMLElement
  expect(tab.tabIndex).toBe(0)
  tab.focus()
  const scrollBefore = window.scrollY
  expect(document.documentElement.scrollHeight).toBeGreaterThan(window.innerHeight)
  const spaceDown = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
  tab.dispatchEvent(spaceDown)
  expect(spaceDown.defaultPrevented).toBe(true)
  await userEvent.keyboard(' ')
  expect(select).toHaveBeenCalledTimes(1)
  expect(window.scrollY).toBe(scrollBefore)

  disabled.set(true)
  flush()
  expect(tab.getAttribute('aria-disabled')).toBe('true')
  expect(getComputedStyle(tab).cursor).toBe('not-allowed')
  expect(getComputedStyle(tab).opacity).toBe('0.4')
  expect(tab.tabIndex).toBe(-1)
  tab.click()
  await userEvent.keyboard('{Enter} ')
  expect(select).toHaveBeenCalledTimes(1)

  disabled.set(false)
  flush()
  expect(tab.hasAttribute('aria-disabled')).toBe(false)
  expect(getComputedStyle(tab).cursor).toBe('pointer')
  expect(getComputedStyle(tab).opacity).toBe('1')
  expect(tab.tabIndex).toBe(0)
})

test('交给 Tab 的原生属性继续更新，禁用只暂时覆盖焦点顺序', () => {
  const disabled = createState(false)
  const htmlProps = createState({ title: '初始说明', tabIndex: 4 })
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => (
    <UIKitRoot>
      <Tab
        selected={false}
        disabled={disabled}
        panelId="panel"
        onSelect={() => {}}
        shadowProps={{ htmlProps }}
      >
        概况
      </Tab>
    </UIKitRoot>
  ), host)

  const tab = host.querySelector<HTMLElement>('[role="tab"]')!
  expect([tab.title, tab.tabIndex]).toEqual(['初始说明', 4])

  disabled.set(true)
  htmlProps.set({ title: '更新说明', tabIndex: 3 })
  flush()
  expect([tab.title, tab.tabIndex]).toEqual(['更新说明', -1])

  disabled.set(false)
  flush()
  expect([tab.title, tab.tabIndex]).toEqual(['更新说明', 3])
})

test('显式 ID 更新后标签、面板与关联属性一起跟随', async () => {
  const id = createState<string | undefined>('group')
  const label = createState('第一组')
  const items = [{ value: 'one', label: '概况' }] as const
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => (
    <UIKitRoot>
      <Tabs id={id} label={label} items={items} value="one" onChange={() => {}}>{value => value}</Tabs>
    </UIKitRoot>
  ), host)

  const tab = () => host.querySelector<HTMLElement>('[role="tab"]')!
  const panel = () => host.querySelector<HTMLElement>('[role="tabpanel"]')!
  const tablist = () => host.querySelector<HTMLElement>('[role="tablist"]')!
  expect(tab().id).toBe('group-tab-one')
  expect(tab().getAttribute('aria-controls')).toBe('group-panel-one')
  expect(panel().id).toBe('group-panel-one')
  expect(panel().getAttribute('aria-labelledby')).toBe('group-tab-one')
  expect(tablist().getAttribute('aria-label')).toBe('第一组')

  id.set('renamed')
  label.set('重命名组')
  flush()
  expect(tab().id).toBe('renamed-tab-one')
  expect(tab().getAttribute('aria-controls')).toBe('renamed-panel-one')
  expect(panel().id).toBe('renamed-panel-one')
  expect(panel().getAttribute('aria-labelledby')).toBe('renamed-tab-one')
  expect(tablist().getAttribute('aria-label')).toBe('重命名组')
  expect(tab().tabIndex).toBe(0)
})

test('组 ID 更新后，已移动的焦点仍保持可 Tab 进入', async () => {
  const id = createState<string | undefined>('group')
  const items = [
    { value: 'one', label: '第一项' },
    { value: 'two', label: '第二项', disabled: true },
    { value: 'three', label: '第三项' },
  ] as const
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => (
    <UIKitRoot>
      <Tabs id={id} label="测试组" items={items} value="one" onChange={() => {}}>{value => value}</Tabs>
    </UIKitRoot>
  ), host)

  await userEvent.tab()
  await userEvent.keyboard('{ArrowRight}')
  const tabs = () => Array.from(host.querySelectorAll<HTMLElement>('[role="tab"]'))
  expect(document.activeElement).toBe(tabs()[2])
  expect(tabs()[2]?.tabIndex).toBe(0)

  id.set('renamed')
  flush()
  expect(document.activeElement).toBe(tabs()[2])
  expect(tabs()[0]?.tabIndex).toBe(-1)
  expect(tabs()[2]?.tabIndex).toBe(0)
  expect(tabs()[2]?.id).toBe('renamed-tab-three')
})

test('不同实例生成不同关联 ID，显式 ID 可定位当前组', () => {
  const host = document.body.appendChild(document.createElement('main'))
  const items = [{ value: 'overview', label: '概况' }] as const
  dispose = render(() => (
    <UIKitRoot>
      <Tabs label="第一组" items={items} value="overview" onChange={() => {}}>{value => value}</Tabs>
      <Tabs label="第二组" items={items} value="overview" onChange={() => {}}>{value => value}</Tabs>
      <Tabs id="summary" label="第三组" items={items} value="overview" onChange={() => {}}>{value => value}</Tabs>
    </UIKitRoot>
  ), host)
  const tabs = Array.from(host.querySelectorAll('[role="tab"]'))
  expect(new Set(tabs.map(tab => tab.id)).size).toBe(3)
  expect(host.querySelector('#summary')).not.toBeNull()
  expect(tabs[2]?.id).toBe('summary-tab-overview')
  expect(tabs[2]?.getAttribute('aria-controls')).toBe('summary-panel-overview')
  for (const tab of tabs) {
    const panel = document.getElementById(tab.getAttribute('aria-controls')!)
    expect(panel?.getAttribute('aria-labelledby')).toBe(tab.id)
  }
})

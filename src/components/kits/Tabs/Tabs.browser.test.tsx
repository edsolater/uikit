/** 使用真实 DOM 验证受控标签的内容交接、焦点及缺省关联。 */
import { createState, flush, render, val } from '@/foundation'
import { afterEach, expect, test, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { UIKitRoot } from '../UIKitRoot/UIKitRoot'
import { Tabs } from './Tabs'

let dispose: (() => void) | undefined

afterEach(() => {
  dispose?.()
  document.body.replaceChildren()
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
  await expect.element(first).toHaveAttribute('aria-selected', 'true')
  await expect.element(first).toHaveAttribute('tabindex', '0')
  await expect.element(third).toHaveAttribute('tabindex', '-1')
  await expect.element(tablist.getByRole('tab', { name: '第二项' })).toBeDisabled()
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

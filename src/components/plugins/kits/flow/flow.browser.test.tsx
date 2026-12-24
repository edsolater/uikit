import { afterEach, beforeEach, expect, test } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import type { CDPSession } from '@vitest/browser-playwright'
import { FlowBasicExample } from './examples/basic'
import { Container, Piv, Show, UIKitRoot, createState, flow, flowArea, flush, render } from '@/index'

let dispose: (() => void) | undefined

beforeEach(() => page.viewport(1024, 768))

afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

test('切换、跨组移动和卸载保留同一内容宿主', async () => {
  const visible = createState(true)
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => (
    <UIKitRoot>
      <Container use={flowArea()} style={{ width: '640px', height: '360px' }}>
        <Show when={visible}>
          <Piv use={flow({ title: '记录' })}>
            <input />
            <div style={{ height: '900px' }} />
          </Piv>
        </Show>
        <Piv use={flow({ title: '说明' })}>统计说明</Piv>
      </Container>
    </UIKitRoot>
  ), host)
  const tabs = () => Array.from(host.querySelectorAll<HTMLElement>('.dv-tab'))
  const record = () => tabs().find(tab => tab.textContent === '记录')!
  const info = () => tabs().find(tab => tab.textContent === '说明')!
  await userEvent.click(record())
  const input = host.querySelector('input')!
  const content = input.parentElement!
  input.value = '未提交'
  content.scrollTop = 80
  expect(content.scrollTop).toBe(80)
  const check = () => {
    expect(host.querySelector('input')).toBe(input)
    expect(input.parentElement).toBe(content)
    expect(input.value).toBe('未提交')
    expect(content.scrollTop).toBe(80)
  }
  await userEvent.click(info())
  await userEvent.click(record())
  check()
  await userEvent.dragAndDrop(record(), host.querySelector('.dv-content-container')!, {
    targetPosition: { x: 10, y: 160 },
  })
  expect(host.querySelectorAll('.dv-groupview')).toHaveLength(2)
  check()
  visible.set(false)
  flush()
  expect(tabs()).toHaveLength(1)
  expect(host.querySelector('input')).toBeNull()
  visible.set(true)
  flush()
  expect(tabs()).toHaveLength(2)
  const area = host.querySelector('[data-plugin~="flow-area"]')!
  dispose()
  dispose = undefined
  expect(area.querySelector('.flow-layout')).toBeNull()
})

function mountExample() {
  const host = document.body.appendChild(document.createElement('div'))
  host.style.width = '640px'
  dispose = render(() => <UIKitRoot><FlowBasicExample /></UIKitRoot>, host)
  const tabs = () => Array.from(host.querySelectorAll<HTMLElement>('.dv-tab'))
  const tab = (title: string) => tabs().find(item => item.textContent === title)!
  return { host, tabs, tab }
}

test.each(['左', '右', '上', '下'])('示例向%s拆分并拖回中央，移空的组消失', async direction => {
  const { host, tab } = mountExample()
  const record = () => tab('记录')
  const info = () => tab('统计说明')
  const target = host.querySelector<HTMLElement>('.dv-content-container')!
  await expect.poll(() => target.clientWidth).toBe(640)
  const { width, height } = target.getBoundingClientRect()
  const horizontal = direction === '左' || direction === '右'
  const before = direction === '左' || direction === '上'
  const edge = (size: number) => before ? 10 : size - 10
  await userEvent.dragAndDrop(record(), target, {
    targetPosition: {
      x: horizontal ? edge(width) : width / 2,
      y: horizontal ? height / 2 : edge(height),
    },
  })
  expect(host.querySelectorAll('.dv-groupview')).toHaveLength(2)
  const axis = horizontal ? 'left' : 'top'
  const distance = record().getBoundingClientRect()[axis] - info().getBoundingClientRect()[axis]
  expect(Math.sign(distance)).toBe(before ? -1 : 1)
  const group = info().closest('.dv-groupview')!
  await userEvent.dragAndDrop(record(), group.querySelector('.dv-content-container')!)
  expect(host.querySelectorAll('.dv-groupview')).toHaveLength(1)
  expect(record().closest('.dv-groupview')).toBe(group)
})

test('示例可编辑、重排标签并切换回原编辑框', async () => {
  const { host, tabs, tab } = mountExample()
  const notes = host.querySelector('textarea')!
  await userEvent.fill(notes, '核对完成')
  await userEvent.dragAndDrop(tab('记录'), tab('统计说明'), {
    targetPosition: { x: 5, y: 12 },
  })
  expect(tabs().map(item => item.textContent)).toEqual(['记录', '统计说明'])
  await userEvent.click(tab('统计说明'))
  await userEvent.click(tab('记录'))
  expect(host.querySelector('textarea')).toBe(notes)
  expect(notes.value).toBe('核对完成')
})

test('标签随宿主存续，删除键仍可编辑记录', async () => {
  const { host, tabs, tab } = mountExample()
  await userEvent.click(tab('记录'))
  tab('记录').focus()
  await userEvent.keyboard('{Delete}{Backspace}')
  expect(tabs()).toHaveLength(2)
  const notes = host.querySelector('textarea')!
  await userEvent.fill(notes, '记录')
  await userEvent.keyboard('{Backspace}')
  expect(notes.value).toBe('记')
})

test('拖动中显示落点预览，松开后可通过分隔线调整宽度', async () => {
  const { host, tab } = mountExample()
  const source = tab('记录').getBoundingClientRect()
  const target = host.querySelector('.dv-content-container')!.getBoundingClientRect()
  const frame = window.frameElement!.getBoundingClientRect()
  const session = (await cdp()) as CDPSession
  function mouse(type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number) {
    return session.send('Input.dispatchMouseEvent', {
      type, x: frame.left + x, y: frame.top + y,
      button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1,
    })
  }
  const x = source.left + source.width / 2
  const y = source.top + source.height / 2
  const endX = target.left + 10
  const endY = target.top + target.height / 2
  await mouse('mousePressed', x, y)
  await mouse('mouseMoved', x, y + 15)
  await mouse('mouseMoved', endX, endY)
  await mouse('mouseMoved', endX + 1, endY)
  try {
    await expect.poll(() => {
      const preview = host.querySelector('.dv-drop-target-selection, .dv-drop-target-anchor')
      return preview && preview.getBoundingClientRect().width > 0 && getComputedStyle(preview).opacity !== '0'
    }).toBe(true)
  } finally {
    await mouse('mouseReleased', endX + 1, endY)
  }
  const group = tab('记录').closest('.dv-groupview')!
  const width = group.getBoundingClientRect().width
  const sash = host.querySelector<HTMLElement>('.dv-sash.dv-enabled')!
  expect(getComputedStyle(sash).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
  const rect = sash.getBoundingClientRect()
  await userEvent.dragAndDrop(sash, sash, {
    sourcePosition: { x: rect.width / 2, y: rect.height / 2 },
    targetPosition: { x: rect.width / 2 + 50, y: rect.height / 2 },
  })
  expect(group.getBoundingClientRect().width).toBeGreaterThan(width)
})

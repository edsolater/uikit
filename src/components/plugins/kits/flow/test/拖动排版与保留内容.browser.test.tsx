/**
 * 用标签示例和普通标题重排、拆分、合并内容，核对编辑与阅读能否继续。
 * 在真实浏览器里从可见控件操作，分别验证默认反馈、关闭反馈和替换分隔线。
 * 场景和通过条件见同目录 Behavior.md。
 */
import { afterEach, beforeEach, expect, test } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import type { CDPSession } from '@vitest/browser-playwright'
import { onCleanup } from '@/foundation'
import { FlowBasicExample, reportTabs } from '../examples/basic'
import {
  Container,
  For,
  Piv,
  Show,
  UIKitRoot,
  createState,
  flow,
  flowArea,
  droppable,
  flush,
  render,
  usePlugin,
  val,
} from '@/index'

let dispose: (() => void) | undefined

beforeEach(() => page.viewport(1024, 700))

afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

test('切换、跨组移动和卸载保留同一内容宿主', async () => {
  const visible = createState(true)
  const host = document.body.appendChild(document.createElement('div'))
  const {
    plugin: letFlowArea,
    controller: { groups },
  } = usePlugin(flowArea)
  dispose = render(
    () => (
      <UIKitRoot>
        <Container use={letFlowArea} style={{ width: '640px', height: '360px' }}>
          <For each={groups}>{group => reportTabs(group, { record: '记录', info: '说明' })}</For>
          <Show when={visible}>
            <Piv style={{ height: '140px', overflow: 'auto' }} use={flow({ id: 'record' })}>
              <input />
              <div style={{ height: '900px' }} />
            </Piv>
          </Show>
          <Piv use={flow({ id: 'info' })}>统计说明</Piv>
        </Container>
      </UIKitRoot>
    ),
    host,
  )
  const tabs = () => Array.from(host.querySelectorAll<HTMLElement>('[role="tab"]'))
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
  await userEvent.click(info())
  await userEvent.dragAndDrop(record(), host.querySelector('[role="tabpanel"]:not([hidden])')!, {
    targetPosition: { x: 10, y: 160 },
  })
  expect(host.querySelectorAll('[role="tablist"]')).toHaveLength(2)
  check()
  await userEvent.dragAndDrop(record(), page.getByRole('tabpanel', { name: '说明' }).element())
  expect(host.querySelectorAll('[role="tablist"]')).toHaveLength(1)
  await userEvent.click(record())
  await expect.poll(() => content.scrollTop).toBe(80)
  check()
  visible.set(false)
  flush()
  expect(tabs()).toHaveLength(1)
  expect(host.querySelector('input')).toBeNull()
  visible.set(true)
  flush()
  expect(tabs()).toHaveLength(2)
  dispose()
  dispose = undefined
  expect(val(groups)).toHaveLength(0)
  expect(host.querySelector('input')).toBeNull()
})

test('普通内容不附加面板外观，跨组后保留外层阅读位置', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const {
    plugin: letFlowArea,
    controller: { groups },
  } = usePlugin(flowArea)
  dispose = render(
    () => (
      <UIKitRoot>
        <Container class="reading" use={letFlowArea} style={{ height: '180px' }}>
          <For each={groups}>{group => reportTabs(group, { record: '记录', info: '说明' })}</For>
          <Piv use={flow({ id: 'info' })}>简述</Piv>
          <Piv class="article" use={flow({ id: 'record' })}>
            <div style={{ height: '900px' }} />
          </Piv>
        </Container>
      </UIKitRoot>
    ),
    host,
  )
  const panel = () => host.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])')!
  const content = panel().querySelector<HTMLElement>('.article')!
  expect(content.clientHeight).toBe(900)
  expect(getComputedStyle(content).overflow).toBe('visible')
  expect(host.querySelector('.reading')!.clientHeight).toBe(180)
  for (const node of [content, content.parentElement!]) {
    expect(getComputedStyle(node).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(getComputedStyle(node).borderTopWidth).toBe('0px')
    expect(getComputedStyle(node).boxShadow).toBe('none')
  }
  content.parentElement!.scrollTop = 122
  expect(content.parentElement!.scrollTop).toBe(122)
  await userEvent.dragAndDrop(host.querySelector('[role="tab"][aria-selected="true"]')!, panel(), {
    targetPosition: { x: 5, y: 60 },
  })
  expect(host.querySelectorAll('[role="tablist"]')).toHaveLength(2)
  expect(content.parentElement!.scrollTop).toBe(122)
})

test.each([true, false])('普通控件在关闭反馈时可拆分，保留默认热区为 %s', async keepDivider => {
  const host = document.body.appendChild(document.createElement('div'))
  const {
    plugin: letFlowArea,
    controller: { groups },
  } = usePlugin(flowArea, {
    feedback: false,
    renderDivider: keepDivider ? undefined : () => null,
  })
  const current = createState('first')
  dispose = render(
    () => (
      <UIKitRoot>
        <Container use={letFlowArea}>
          <For each={groups}>
            {group =>
              group.mount(
                <Piv>
                  <For each={group.members}>
                    {member => (
                      <Piv>
                        <Piv use={member.handle} class="handle">
                          {member.id === 'first' ? '摘要' : '原文'}
                        </Piv>
                        <Piv
                          class="body"
                          use={member.slot}
                          style={{ height: '110px' }}
                          htmlProps={{ hidden: val(group.members).length > 1 && val(current) !== member.id }}
                        />
                      </Piv>
                    )}
                  </For>
                </Piv>,
              )
            }
          </For>
          <Piv use={flow({ id: 'first' })}>简述</Piv>
          <Piv use={flow({ id: 'second' })}>全文</Piv>
        </Container>
      </UIKitRoot>
    ),
    host,
  )
  expect(host.querySelector('[role="tab"]')).toBeNull()
  const active = () => host.querySelector<HTMLElement>('.body:not([hidden])')!
  expect(active().textContent).toBe('简述')
  current.set('second')
  flush()
  expect(active().textContent).toBe('全文')
  await userEvent.dragAndDrop(host.querySelector('.handle')!, active(), { targetPosition: { x: 8, y: 50 } })
  expect(val(groups)).toHaveLength(2)
  const bodies = host.querySelectorAll('.body:not([hidden])')
  expect(bodies).toHaveLength(2)
  const [left, right] = Array.from(bodies, body => body.getBoundingClientRect())
  expect(left.width).toBeGreaterThan(0)
  expect(left.width).toBeCloseTo(right.width, 0)
  const divider = host.querySelector('[role="separator"]')
  if (!keepDivider) {
    expect(divider).toBeNull()
    expect(right.left).toBeCloseTo(left.right, 0)
    return
  }
  expect(divider).not.toBeNull()
  expect(right.left - left.right).toBeGreaterThanOrEqual(8)
  const rect = divider!.getBoundingClientRect()
  const row = await pixels(rect.left, rect.top + 20, rect.width, 1)
  expect(row.every((channel, index) => channel === row[index % 4])).toBe(true)
  await userEvent.dragAndDrop(divider!, divider!, { sourcePosition: { x: 2, y: 20 }, targetPosition: { x: 32, y: 20 } })
  expect(bodies[0].getBoundingClientRect().width - left.width).toBeCloseTo(30, 0)
})

test('同名标签只在自己的区域内移动，保留键盘选择', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  let received = false
  dispose = render(
    () => (
      <UIKitRoot>
        <Piv
          class="outside"
          use={droppable({
            onDrop: () => {
              received = true
            },
          })}
        >
          普通接收器
        </Piv>
        <FlowBasicExample />
        <FlowBasicExample />
      </UIKitRoot>
    ),
    host,
  )
  const areas = host.querySelectorAll('[role="tablist"]')
  const tabs = areas[0].querySelectorAll<HTMLElement>('[role="tab"]')
  tabs[1].focus()
  await userEvent.keyboard('{ArrowLeft}{Enter}')
  expect(tabs[0].getAttribute('aria-selected')).toBe('true')
  await userEvent.dragAndDrop(tabs[0], host.querySelector('.outside')!)
  expect(received).toBe(false)
  await userEvent.dragAndDrop(tabs[0], host.querySelectorAll('[role="tabpanel"]:not([hidden])')[1])
  for (const area of areas)
    expect(Array.from(area.querySelectorAll('[role="tab"]'), item => item.textContent)).toEqual(['统计说明', '记录'])
})

function mountExample() {
  const host = document.body.appendChild(document.createElement('div'))
  host.style.width = '640px'
  dispose = render(
    () => (
      <UIKitRoot>
        <FlowBasicExample />
      </UIKitRoot>
    ),
    host,
  )
  const tabs = () => Array.from(host.querySelectorAll<HTMLElement>('[role="tab"]'))
  const tab = (title: string) => tabs().find(item => item.textContent === title)!
  return { host, tabs, tab }
}

test.each(['左', '右', '上', '下'])('示例向%s拆分并拖回中央，移空的组消失', async direction => {
  const { host, tab } = mountExample()
  const record = () => tab('记录')
  const info = () => tab('统计说明')
  const target = host.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])')!
  await expect.poll(() => target.clientWidth).toBeGreaterThan(0)
  const { width, height } = target.getBoundingClientRect()
  const horizontal = direction === '左' || direction === '右'
  const before = direction === '左' || direction === '上'
  const edge = (size: number) => (before ? 10 : size - 10)
  await userEvent.dragAndDrop(record(), target, {
    targetPosition: {
      x: horizontal ? edge(width) : width / 2,
      y: horizontal ? height / 2 : edge(height),
    },
  })
  expect(host.querySelectorAll('[role="tablist"]')).toHaveLength(2)
  const axis = horizontal ? 'left' : 'top'
  const distance = record().getBoundingClientRect()[axis] - info().getBoundingClientRect()[axis]
  expect(Math.sign(distance)).toBe(before ? -1 : 1)
  const divider = host.querySelector('[role="separator"]')!
  const rect = divider.getBoundingClientRect()
  expect(horizontal ? rect.width : rect.height).toBeGreaterThanOrEqual(8)
  // 四个拆分方向分别从竖线左右、横线上下的透明边缘起拖。
  const start = (horizontal ? rect.width : rect.height) / 2 + (before ? -3 : 3)
  const point = (offset: number) => (horizontal ? { x: offset, y: 30 } : { x: 30, y: offset })
  await userEvent.dragAndDrop(divider, divider, {
    sourcePosition: point(start),
    targetPosition: point(start + 24),
  })
  expect(divider.getBoundingClientRect()[axis] - rect[axis]).toBeCloseTo(24, 0)
  expect(host.querySelectorAll('[role="tabpanel"]:not([hidden])')).toHaveLength(2)
  await userEvent.dragAndDrop(record(), page.getByRole('tabpanel', { name: '统计说明' }).element())
  expect(host.querySelectorAll('[role="tablist"]')).toHaveLength(1)
  expect(host.querySelector('[role="separator"]')).toBeNull()
  expect(host.querySelectorAll('[role="tab"]')).toHaveLength(2)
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
  const other = tab('统计说明')
  await userEvent.dragAndDrop(tab('记录'), other, { targetPosition: { x: other.clientWidth - 5, y: 12 } })
  expect(tabs().map(item => item.textContent)).toEqual(['统计说明', '记录'])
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

// 从浏览器实际绘制的区域读像素，不依赖提示和分隔线的绘制方式。
async function pixels(x: number, y: number, width: number, height: number) {
  const frame = window.frameElement!.getBoundingClientRect()
  await new Promise(requestAnimationFrame)
  const session = (await cdp()) as CDPSession
  const { data } = await session.send('Page.captureScreenshot', {
    format: 'png',
  })
  const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob())

  const ctx = new OffscreenCanvas(width, height).getContext('2d')!
  ctx.drawImage(image, -Math.round(frame.left + x), -Math.round(frame.top + y))
  image.close()
  return Array.from(ctx.getImageData(0, 0, width, height).data)
}

test('拖动中显示落点预览，松开后可通过分隔线调整宽度', async () => {
  const { host, tab } = mountExample()
  const handle = tab('记录')
  expect(getComputedStyle(handle).cursor).toBe('grab')
  const source = handle.getBoundingClientRect()
  const target = host.querySelector('[role="tabpanel"]:not([hidden])')!.getBoundingClientRect()
  const frame = window.frameElement!.getBoundingClientRect()
  const session = (await cdp()) as CDPSession
  function mouse(type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number) {
    return session.send('Input.dispatchMouseEvent', {
      type,
      x: frame.left + x,
      y: frame.top + y,
      button: 'left',
      buttons: type === 'mouseReleased' ? 0 : 1,
      clickCount: 1,
    })
  }
  const x = source.left + source.width / 2
  const y = source.top + source.height / 2
  const endX = target.left + 10
  const endY = target.top + target.height / 2
  const leftEdge = () => pixels(target.left, endY, 4, 48)
  const rightEdge = () => pixels(target.right - 4, endY, 4, 48)
  const upperEdge = () => pixels(target.right - 4, target.top + 20, 4, 32)
  const lowerEdge = () => pixels(target.right - 4, target.bottom - 52, 4, 32)
  const initialUpper = await upperEdge()
  const initialLower = await lowerEdge()
  const initialLeft = await leftEdge()
  const initialRight = await rightEdge()
  await mouse('mousePressed', x, y)
  await mouse('mouseMoved', x, y + 15)
  try {
    await expect.poll(() => getComputedStyle(handle).cursor).toBe('grabbing')
    expect(handle.getBoundingClientRect().top).toBe(source.top)
    const other = tab('统计说明')
    const rect = other.getBoundingClientRect()
    const startMark = () => pixels(rect.left, rect.top + 5, 3, 12)
    const endMark = () => pixels(rect.right - 3, rect.top + 5, 3, 12)
    const initialStart = await startMark()
    const initialEnd = await endMark()
    await mouse('mouseMoved', rect.left + 4, y)
    expect(await startMark()).not.toEqual(initialStart)
    expect(await endMark()).toEqual(initialEnd)
    await mouse('mouseMoved', rect.left + rect.width * 0.75, y)
    expect(await startMark()).toEqual(initialStart)
    expect(await endMark()).not.toEqual(initialEnd)
    await mouse('mouseMoved', endX, endY)
    expect(await leftEdge()).not.toEqual(initialLeft)
    expect(await rightEdge()).toEqual(initialRight)
    await mouse('mouseMoved', target.right - 10, endY)
    expect(await rightEdge()).not.toEqual(initialRight)
    expect(await leftEdge()).toEqual(initialLeft)
    // 在同一条边的上半和下半取样，确认预览跟随指针切换方向。
    const middle = target.left + target.width / 2
    await mouse('mouseMoved', middle, target.top + 10)
    expect(await upperEdge()).not.toEqual(initialUpper)
    expect(await lowerEdge()).toEqual(initialLower)
    await mouse('mouseMoved', middle, target.bottom - 10)
    expect(await lowerEdge()).not.toEqual(initialLower)
    expect(await upperEdge()).toEqual(initialUpper)
    // 回到同组中央，原来的落点提示应撤回。
    await mouse('mouseMoved', middle, endY)
    expect(await lowerEdge()).toEqual(initialLower)
    expect(await leftEdge()).toEqual(initialLeft)
    await mouse('mouseMoved', endX, endY)
  } finally {
    await mouse('mouseReleased', endX + 1, endY)
  }
  expect(getComputedStyle(tab('记录')).cursor).toBe('grab')
  const panel = page.getByRole('tabpanel', { name: '记录' }).element()
  const width = panel.getBoundingClientRect().width
  expect(await leftEdge()).toEqual(initialLeft)
  const sash = host.querySelector<HTMLElement>('[role="separator"]')!
  expect(getComputedStyle(sash).cursor).toBe('col-resize')
  await userEvent.hover(tab('记录'))
  const rect = sash.getBoundingClientRect()
  const line = () => pixels(rect.left, rect.top + 50, rect.width, 1)
  const idle = await line()
  await userEvent.hover(sash)
  const hover = await line()
  // 同一行里，只有一列像素区别于背景，悬停后与背景反差更大。
  const contrast = (row: number[]) =>
    row
      .filter((_, i) => i % 4 === 0)
      .map(value => Math.abs(value - row[0]))
      .filter(Boolean)
  expect(contrast(idle)).toHaveLength(1)
  expect(contrast(hover)[0]).toBeGreaterThan(contrast(idle)[0])
  await userEvent.dragAndDrop(sash, sash, {
    sourcePosition: { x: rect.width / 2, y: rect.height / 2 },
    targetPosition: { x: rect.width / 2 + 50, y: rect.height / 2 },
  })
  expect(panel.getBoundingClientRect().width).toBeGreaterThan(width)
})

test.each([
  ['vertical', 1],
  ['horizontal', 1],
  ['vertical', 22],
  ['horizontal', 22],
] as const)('外层替换 %s 分隔线，视觉尺寸 %ipx，热区独立并随合并释放', async (orientation, thickness) => {
  const host = document.body.appendChild(document.createElement('div'))
  let disposed = 0
  const {
    plugin: letFlowArea,
    controller: { groups, dividers },
  } = usePlugin(flowArea, {
    renderDivider({ orientation, plugin: letResize }) {
      onCleanup(() => {
        disposed++
      })
      return (
        <Piv
          use={letResize}
          style={orientation === 'vertical' ? { width: `${thickness}px` } : { height: `${thickness}px` }}
        >
          {thickness > 1 && (
            <svg width="18" height="18">
              <rect width="18" height="18" />
            </svg>
          )}
        </Piv>
      )
    },
  })
  expect(val(dividers)).toHaveLength(0)
  dispose = render(
    () => (
      <UIKitRoot>
        <Container use={letFlowArea} style={{ width: '640px', height: '360px' }}>
          <For each={groups}>{group => reportTabs(group, { a: '甲', b: '乙' })}</For>
          <Piv use={flow({ id: 'a' })}>甲内容</Piv>
          <Piv use={flow({ id: 'b' })}>乙内容</Piv>
        </Container>
      </UIKitRoot>
    ),
    host,
  )
  const vertical = orientation === 'vertical'
  const size = vertical ? 'width' : 'height'
  await userEvent.dragAndDrop(
    host.querySelector('[role="tab"]')!,
    host.querySelector('[role="tabpanel"]:not([hidden])')!,
    {
      targetPosition: vertical ? { x: 8, y: 100 } : { x: 200, y: 8 },
    },
  )
  expect(host.querySelectorAll('[role="separator"]')).toHaveLength(1)
  expect(val(dividers)[0].orientation).toBe(orientation)
  expect(disposed).toBe(0)
  const divider = host.querySelector('[role="separator"]')!
  expect(divider.getAttribute('aria-orientation')).toBe(orientation)
  expect(divider.getBoundingClientRect()[size]).toBe(thickness)
  const [first, second] = host.querySelectorAll('[role="tabpanel"]:not([hidden])')
  const before = first.getBoundingClientRect()[size]
  // 细线从中心外 3px 处起拖，宽手柄从外层提供的图标起拖。
  const grip = (thickness === 1 ? divider : divider.querySelector('rect')!).getBoundingClientRect()
  const x = grip.left + grip.width / 2 - (vertical && thickness === 1 ? 3 : 0)
  const y = grip.top + grip.height / 2 - (!vertical && thickness === 1 ? 3 : 0)
  const hit = document.elementFromPoint(x, y)!
  const start = { x: x - hit.getBoundingClientRect().left, y: y - hit.getBoundingClientRect().top }
  await userEvent.dragAndDrop(hit, hit, {
    sourcePosition: start,
    targetPosition: vertical ? { ...start, x: start.x + 40 } : { ...start, y: start.y + 40 },
  })
  expect(first.getBoundingClientRect()[size] - before).toBeCloseTo(40, 0)
  await userEvent.dragAndDrop(page.getByRole('tab', { name: '甲' }).element(), second)
  expect(val(dividers)).toHaveLength(0)
  expect(host.querySelector('[role="separator"]')).toBeNull()
  expect(disposed).toBe(1)
})

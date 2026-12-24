import { expect, test } from 'vitest'
import { createState, flush, render } from '@/foundation'
import { cssRoot } from '@/style-system'
import { Button } from '../Button/Button'
import { Text } from '../Text/Text'
import { Heading } from '../Heading/Heading'
import { Content } from './Content'
import '@/css/uikit-root.css'

test('内容只裁块向首尾，相邻块的外边距自然折叠', () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const authored = document.head.appendChild(document.createElement('style'))
  authored.textContent = `
    .content-test-blocks { border: 2px solid transparent; padding: 5px 9px; }
    .content-test-item { margin: 20px 17px 12px 23px; }
    .content-test-inner { margin-inline: 3px 7px; }
  `
  const host = document.body.appendChild(document.createElement('main'))
  const dispose = render(
    () => (
      <Content class="content-test-blocks">
        <div class="content-test-item">
          <div class="content-test-inner">首项</div>
        </div>
        <div class="content-test-item">末项</div>
      </Content>
    ),
    host,
  )

  try {
    const content = host.firstElementChild!
    const first = content.children[0]!
    const last = content.children[1]!
    const inner = first.firstElementChild!
    const edge = content.getBoundingClientRect()
    const firstRect = first.getBoundingClientRect()
    const lastRect = last.getBoundingClientRect()
    const innerRect = inner.getBoundingClientRect()
    expect(content.matches('div.Content')).toBe(true)
    expect(firstRect.top - edge.top).toBeCloseTo(7, 1)
    expect(edge.bottom - lastRect.bottom).toBeCloseTo(7, 1)
    for (const item of [firstRect, lastRect]) {
      expect(item.left - edge.left - 11).toBeCloseTo(23, 1)
      expect(edge.right - item.right - 11).toBeCloseTo(17, 1)
    }
    expect(lastRect.top - firstRect.bottom).toBeCloseTo(20, 1)
    expect(innerRect.left - firstRect.left).toBeCloseTo(3, 1)
    expect(firstRect.right - innerRect.right).toBeCloseTo(7, 1)
  } finally {
    dispose()
    host.remove()
    style.remove()
    authored.remove()
  }
})

test('文字与按钮在 Content 内保持显式左右外边距，换行和显隐遵循普通文档流', () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const authored = document.head.appendChild(document.createElement('style'))
  authored.textContent = `
    .content-test-flow { box-sizing: content-box; inline-size: 360px; font: 16px/20px monospace; }
    .content-test-button { inline-size: 50px; block-size: 28px; min-inline-size: 0; min-block-size: 0; padding: 0; }
    .content-test-explicit .content-test-button { margin-inline: 13px 17px; }
  `
  const host = document.body.appendChild(document.createElement('main'))
  const visible = createState(true)
  const inlineItems = () => (
    <>
      <Text inline>提交</Text>{'前，'}<Button class="content-test-button" if={visible}>确认</Button>{'后。'}
      <Button class="content-test-button">取消</Button>{'结束。'}
    </>
  )
  const dispose = render(() => (
    <>
      <Content class="content-test-flow">{inlineItems()}</Content>
      <div class="content-test-flow">{inlineItems()}</div>
    </>
  ), host)

  try {
    const [content, ordinary] = host.querySelectorAll<HTMLElement>('.content-test-flow')
    const firstButton = content.querySelector('button')!
    expect(getComputedStyle(firstButton).marginInline).toBe('0px')
    expect(getComputedStyle(content.querySelector('span.Text')!).marginInline).toBe('0px')
    const geometry = (root: HTMLElement) => {
      const { left, top } = root.getBoundingClientRect()
      const position = (rect: DOMRect) => [rect.x - left, rect.y - top, rect.width]
      const buttons = [...root.querySelectorAll('button')].map(button => position(button.getBoundingClientRect()))
      const range = document.createRange()
      range.selectNodeContents(root)
      return { buttons, fragments: [...range.getClientRects()].map(position) }
    }
    expect(geometry(content)).toEqual(geometry(ordinary))
    host.classList.add('content-test-explicit')
    expect(getComputedStyle(firstButton).marginInline).toBe('13px 17px')
    const wide = geometry(content)
    expect(wide).toEqual(geometry(ordinary))
    expect(wide.buttons[0]![1]).toBe(wide.buttons[1]![1])

    content.style.inlineSize = ordinary.style.inlineSize = '110px'
    const wrapped = geometry(content)
    expect(wrapped).toEqual(geometry(ordinary))
    expect(wrapped.buttons[1]![1]).toBeGreaterThan(wrapped.buttons[0]![1]!)

    visible.set(false)
    flush()
    expect(content.querySelectorAll('button')).toHaveLength(1)
    expect(geometry(content)).toEqual(geometry(ordinary))
    visible.set(true)
    flush()
    expect(geometry(content)).toEqual(wrapped)
  } finally {
    dispose()
    host.remove()
    style.remove()
    authored.remove()
  }
})

test('内容只在相邻标题与正文之间产生留白', () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const host = document.body.appendChild(document.createElement('main'))
  const visible = createState(true)
  const dispose = render(
    () => (
      <Content>
        <Heading if={visible}>标题</Heading>
        <Text>正文</Text>
      </Content>
    ),
    host,
  )

  try {
    const content = host.firstElementChild!
    const title = content.querySelector('.HeadingRegion')!
    const text = content.querySelector('.Text')!
    const interBlockMargin = Math.max(
      parseFloat(getComputedStyle(title).marginBlockEnd),
      parseFloat(getComputedStyle(text).marginBlockStart),
    )
    expect(title.getBoundingClientRect().top).toBeCloseTo(content.getBoundingClientRect().top, 1)
    expect(text.getBoundingClientRect().top - title.getBoundingClientRect().bottom).toBeCloseTo(interBlockMargin, 1)
    expect(text.getBoundingClientRect().bottom).toBeCloseTo(content.getBoundingClientRect().bottom, 1)
    visible.set(false)
    flush()
    expect(content.querySelector('.HeadingRegion')).toBeNull()
    expect(text.getBoundingClientRect().top).toBeCloseTo(content.getBoundingClientRect().top, 1)
    expect(text.getBoundingClientRect().bottom).toBeCloseTo(content.getBoundingClientRect().bottom, 1)
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

import { expect, test } from 'vitest'
import { createState, flush, render } from '@/foundation'
import { cssRoot } from '@/style-system'
import { Text } from '../Text/Text'
import { Heading } from '../Heading/Heading'
import { Content } from './Content'
import '@/css/uikit-root.css'

test('内容裁掉四边触边外边距，并保留直系内容之间的间距', () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const authored = document.head.appendChild(document.createElement('style'))
  authored.textContent = `
    .content-test-item { margin: 20px 17px 12px 23px; }
    .content-test-inner { margin-inline: 3px 7px; }
  `
  const host = document.body.appendChild(document.createElement('main'))
  const dispose = render(
    () => (
      <Content>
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
    expect(getComputedStyle(content).getPropertyValue('margin-trim')).toBe('block')
    expect(firstRect.top).toBeCloseTo(edge.top, 1)
    expect(lastRect.bottom).toBeCloseTo(edge.bottom, 1)
    expect(firstRect.left).toBeCloseTo(edge.left, 1)
    expect(firstRect.right).toBeCloseTo(edge.right, 1)
    expect(lastRect.left).toBeCloseTo(edge.left, 1)
    expect(lastRect.right).toBeCloseTo(edge.right, 1)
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

test('内容只在相邻标题与正文之间产生留白', () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const host = document.body.appendChild(document.createElement('main'))
  const visible = createState(true)
  const dispose = render(
    () => (
      <Content as="section">
        <Heading if={visible}>标题</Heading>
        <Text>正文</Text>
      </Content>
    ),
    host,
  )

  try {
    const content = host.querySelector('section.Content')!
    const title = content.querySelector('.HeadingRegion')!
    const text = content.querySelector('.Text')!
    expect(text.getBoundingClientRect().top - title.getBoundingClientRect().bottom).toBeCloseTo(parseFloat(getComputedStyle(title).marginBlockEnd), 1)
    visible.set(false)
    flush()
    expect(content.querySelector('.HeadingRegion')).toBeNull()
    expect(text.getBoundingClientRect().top).toBeCloseTo(content.getBoundingClientRect().top, 1)
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

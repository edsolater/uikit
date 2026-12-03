/**
 * 承载方言与反馈材质的浏览器验证。
 *
 * 比较 Card 和 Board 的同源视觉、独立身份及动态反馈边界。
 *
 * 防止共享实现引入额外节点、样式污染或失效的动态档位。
 */
import { expect, test } from 'vitest'
import { Board } from './Board'
import { Card } from '../Card/Card'
import { Article } from '../Article/Article'
import { Heading } from '../Heading/Heading'
import { MessageBoard } from '../MessageBoard/MessageBoard'
import { createState, render } from '@/foundation'
import { baseBorderWidth, cssRoot } from '@/style-system'
import { componentBoundaries } from '@/components/tools/ComponentIdentityMarker/ComponentIdentityMarker'
import '@/css/uikit-root.css'

test('Board 使用系统材料并响应根主题', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  const root = document.documentElement
  const previousTheme = root.getAttribute('data-theme')
  root.removeAttribute('data-theme')
  cssRoot.mount()
  const dispose = render(() => <Board>内容</Board>, host)
  try {
    const board = host.firstElementChild!
    const light = getComputedStyle(board).backgroundColor
    expect(style.textContent).toContain('--surface-color-theme')
    expect(style.textContent).not.toContain('var(--color-surface)')
    root.setAttribute('data-theme', 'dark')
    expect(getComputedStyle(board).backgroundColor).not.toBe(light)
  } finally {
    if (previousTheme === null) root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', previousTheme)
    dispose()
    host.remove()
    style.remove()
  }
})

test('Article、Card 和 Board 共享 Block 裁切，裸标签和 Board 网格保持各自布局', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const children = () => (
    <>
      <Heading level={2}>首标题</Heading>
      <p>中间正文</p>
      <Heading level={2}>末标题</Heading>
    </>
  )
  const dispose = render(
    () => (
      <>
        <Article style={{ display: 'flow-root' }}>{children()}</Article>
        <Card>{children()}</Card>
        <Card>
          <Article>{children()}</Article>
        </Card>
        <Board as="section">{children()}</Board>
        <article style={{ display: 'flow-root' }}>{children()}</article>
        <section style={{ display: 'flow-root' }}>{children()}</section>
        <div style={{ display: 'flow-root' }}>{children()}</div>
      </>
    ),
    host,
  )
  try {
    expect([...host.children].map(element => element.tagName)).toEqual([
      'ARTICLE',
      'DIV',
      'DIV',
      'SECTION',
      'ARTICLE',
      'SECTION',
      'DIV',
    ])
    const nestedCard = host.children[2]!
    const nestedArticle = nestedCard.firstElementChild!
    expect(nestedArticle.classList.contains('Card')).toBe(false)
    expect(nestedCard.classList.contains('Card')).toBe(true)
    expect(getComputedStyle(nestedArticle).padding).toBe('0px')
    expect(getComputedStyle(nestedArticle).backgroundColor).toBe(
      'rgba(0, 0, 0, 0)',
    )
    expect(getComputedStyle(nestedArticle).borderTopWidth).toBe('0px')
    expect(getComputedStyle(nestedArticle).boxShadow).toBe('none')
    expect(getComputedStyle(nestedCard).padding).toBe(
      getComputedStyle(host.children[1]!).padding,
    )
    for (const container of [
      host.children[0],
      host.children[1],
      nestedArticle,
    ] as HTMLElement[]) {
      const first = container.firstElementChild!,
        last = container.lastElementChild!
      const content = first.nextElementSibling!
      const computed = getComputedStyle(container),
        rect = container.getBoundingClientRect()
      const innerTop =
        rect.top +
        parseFloat(computed.paddingTop) +
        parseFloat(computed.borderTopWidth)
      const innerBottom =
        rect.bottom -
        parseFloat(computed.paddingBottom) -
        parseFloat(computed.borderBottomWidth)
      expect(getComputedStyle(container).getPropertyValue('margin-trim')).toBe(
        'block',
      )
      expect(
        first.getBoundingClientRect().top - innerTop,
        `${container.tagName}.${container.className}首边界`,
      ).toBeCloseTo(0, 2)
      expect(
        innerBottom - last.getBoundingClientRect().bottom,
        `${container.tagName}.${container.className}末边界`,
      ).toBeCloseTo(0, 2)
      const firstBottomMargin = parseFloat(
        getComputedStyle(first).marginBlockEnd,
      )
      const lastTopMargin = parseFloat(getComputedStyle(last).marginBlockStart)
      expect(firstBottomMargin).toBeGreaterThan(0)
      expect(lastTopMargin).toBeGreaterThan(0)
      expect(
        content.getBoundingClientRect().top -
          first.getBoundingClientRect().bottom,
      ).toBeGreaterThanOrEqual(firstBottomMargin)
      expect(
        last.getBoundingClientRect().top -
          content.getBoundingClientRect().bottom,
      ).toBeGreaterThanOrEqual(lastTopMargin)
    }
    const board = host.children[3]!
    expect(getComputedStyle(board).display).toBe('grid')
    expect(getComputedStyle(board).getPropertyValue('margin-trim')).toBe('block')
    expect(parseFloat(getComputedStyle(board).gap)).toBeGreaterThan(0)
    for (const plain of [...host.children].slice(4)) {
      expect(getComputedStyle(plain).getPropertyValue('margin-trim')).toBe(
        'none',
      )
      expect(
        plain.firstElementChild!.getBoundingClientRect().top -
          plain.getBoundingClientRect().top,
      ).toBeGreaterThan(0)
      expect(
        plain.getBoundingClientRect().bottom -
          plain.lastElementChild!.getBoundingClientRect().bottom,
      ).toBeGreaterThan(0)
    }
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

test('两种方言保持单节点同材质，反馈语气更新不污染旁边的承载', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  const previousBorderWidth = baseBorderWidth.default
  baseBorderWidth.default = '3px'
  cssRoot.mount()
  const variant = createState<'soft' | 'solid' | undefined>(undefined)
  const size = createState<'small' | 'large'>('small')
  const tone = createState<'info' | 'error' | 'success' | 'warning' | undefined>('info')
  const before = componentBoundaries.size
  const dispose = render(
    () => (
      <>
        <Board variant={variant} size={size}>
          承载
        </Board>
        <Card variant={variant} size={size}>
          独立信息
        </Card>
        <MessageBoard tone={tone}>反馈</MessageBoard>
      </>
    ),
    host,
  )
  try {
    expect(host.children).toHaveLength(3)
    const [board, card, message] = [...host.children] as HTMLElement[]
    const boundaries = [...componentBoundaries].slice(before)
    const identitiesFor = (root: HTMLElement) => boundaries
      .filter(boundary => boundary.start.nextElementSibling === root)
      .map(boundary => boundary.componentName)
    expect(identitiesFor(board)).toEqual(['Board', 'Block'])
    expect(identitiesFor(card)).toEqual(['Card', 'Block'])
    expect(identitiesFor(message)).toEqual(['MessageBoard', 'Board', 'Block'])
    for (const property of [
      'background-color',
      'padding',
      'border',
      'border-radius',
      'box-shadow',
    ])
      expect(getComputedStyle(board).getPropertyValue(property)).toBe(
        getComputedStyle(card).getPropertyValue(property),
      )
    const originalBackground = getComputedStyle(card).backgroundColor
    const originalPadding = parseFloat(getComputedStyle(card).padding)
    const originalShadow = getComputedStyle(card).boxShadow
    variant.set('solid')
    size.set('large')
    await expect
      .poll(() => getComputedStyle(card).backgroundColor)
      .not.toBe(originalBackground)
    expect(parseFloat(getComputedStyle(card).padding)).toBeGreaterThan(
      originalPadding,
    )
    variant.set('soft')
    await expect
      .poll(() => getComputedStyle(card).boxShadow)
      .not.toBe(originalShadow)
    expect(getComputedStyle(card).padding).toBe(getComputedStyle(board).padding)
    const border = getComputedStyle(card).borderTopColor
    const messageBorder = getComputedStyle(message).borderTopColor
    expect(getComputedStyle(message).borderTopWidth).toBe('3px')
    expect(message.getAttribute('role')).toBe('status')
    tone.set('error')
    await expect
      .poll(() => getComputedStyle(message).borderTopColor)
      .toBe('rgb(220, 38, 38)')
    expect(message.getAttribute('role')).toBe('alert')
    expect(getComputedStyle(message).borderTopWidth).toBe('3px')
    expect(getComputedStyle(message).borderTopStyle).toBe('solid')
    expect(getComputedStyle(card).borderTopColor).toBe(border)
    tone.set('success')
    await expect
      .poll(() => getComputedStyle(message).borderTopColor)
      .toBe('rgb(22, 163, 74)')
    expect(message.getAttribute('role')).toBe('status')
    expect(getComputedStyle(message).borderTopWidth).toBe('3px')
    tone.set('warning')
    await expect.poll(() => getComputedStyle(message).borderTopColor).toBe('rgb(217, 119, 6)')
    expect(message.getAttribute('role')).toBe('status')
    expect(getComputedStyle(message).borderTopWidth).toBe('3px')
    expect(getComputedStyle(message).borderTopStyle).toBe('solid')
    tone.set(undefined)
    await expect.poll(() => getComputedStyle(message).borderTopColor).toBe(messageBorder)
    expect(getComputedStyle(message).borderTopWidth).toBe('3px')
    expect(message.getAttribute('role')).toBe('status')
    expect(getComputedStyle(card).borderTopColor).toBe(border)
    expect(getComputedStyle(card).borderTopWidth).toBe('3px')
  } finally {
    baseBorderWidth.default = previousBorderWidth
    dispose()
    host.remove()
    style.remove()
  }
})

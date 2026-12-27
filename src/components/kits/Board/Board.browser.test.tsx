/**
 * 在浏览器里比较 Board、Card 和消息面板的外观。
 *
 * 检查 Card 和 Board 样式能否共用，组件身份能否区分。
 *
 * 防止共享实现引入额外节点、样式污染或失效的动态档位。
 */
import { expect, test } from 'vitest'
import { Board } from './Board'
import { Card } from '../Card/Card'
import { Article } from '../Article/Article'
import { Content } from '../Content/Content'
import { Button } from '../Button/Button'
import { MessageBoard } from '../MessageBoard/MessageBoard'
import { createState, render } from '@/foundation'
import { baseBorderWidth, contextEmphasis, cssRoot, cssTokenName, surfaceColorTheme } from '@/style-system'
import { componentBoundaries } from '@/components/tools/kit'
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
    expect(style.textContent).toContain(cssTokenName(surfaceColorTheme))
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

test('材质、强调和尺寸各自切换，撤销后恢复本面板的默认外观', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const variant = createState<'soft' | undefined>()
  const size = createState<'large' | undefined>()
  const dispose = render(() => (
    <>
      <Board variant={variant} size={size}>承载</Board>
      <Board>相邻承载</Board>
    </>
  ), host)
  try {
    const [board, neighbor] = host.children
    const material = (element: Element) => {
      const { backgroundColor, borderTopColor, boxShadow } = getComputedStyle(element)
      return { backgroundColor, borderTopColor, boxShadow }
    }
    const emphasis = () => getComputedStyle(board).getPropertyValue(cssTokenName(contextEmphasis)).trim()
    const initial = material(board)
    const gap = getComputedStyle(board).gap
    variant.set('soft')
    await expect.poll(() => material(board).backgroundColor).not.toBe(initial.backgroundColor)
    expect(emphasis()).toBe('normal')
    const soft = material(board)
    host.style.setProperty(cssTokenName(contextEmphasis), 'soft')
    expect(emphasis()).toBe('soft')
    expect(material(board)).toEqual(soft)
    size.set('large')
    await expect.poll(() => getComputedStyle(board).gap).not.toBe(gap)
    expect(material(neighbor)).toEqual(initial)
    expect(getComputedStyle(neighbor).gap).toBe(gap)
    variant.set(undefined)
    size.set(undefined)
    await expect.poll(() => material(board)).toEqual(initial)
    await expect.poll(() => getComputedStyle(board).gap).toBe(gap)
    expect(emphasis()).toBe('soft')
    host.style.removeProperty(cssTokenName(contextEmphasis))
    expect(emphasis()).toBe('normal')
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

test('卡片和按钮只在普通流中使用默认块外边距', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const dispose = render(() => (
    <>
      <Card>浮层内容</Card>
      <Button>操作</Button>
    </>
  ), host)
  try {
    const [card, button] = host.querySelectorAll<HTMLElement>('.Card, .Button')
    const margins = () => [card, button].map(item => Number.parseFloat(getComputedStyle(item).marginBlockStart))
    const ordinary = margins()
    expect(ordinary.every(margin => margin > 0)).toBe(true)
    expect([card, button].map(item => getComputedStyle(item).marginInlineStart)).toEqual(['0px', '0px'])

    card.popover = 'manual'
    button.dataset.plugin = 'absolute'
    expect(margins()).toEqual([0, 0])

    card.removeAttribute('popover')
    button.removeAttribute('data-plugin')
    expect(margins()).toEqual(ordinary)
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

test('Card 与 Board 拥有承载样式，文章只在自身节点裁边', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const dispose = render(
    () => (
      <>
        <Card><Article>独立正文</Article></Card>
        <Board as="section"><Content>相关说明</Content></Board>
        <article>原生文章</article>
      </>
    ),
    host,
  )
  try {
    const [card, board, plainArticle] = host.children
    const article = card.firstElementChild!
    const content = board.firstElementChild!
    expect(article.matches('article.Article.Content')).toBe(true)
    expect(content.matches('div.Content')).toBe(true)
    expect(getComputedStyle(article).getPropertyValue('margin-trim')).toBe('block')
    expect(getComputedStyle(content).getPropertyValue('margin-trim')).toBe('block')
    expect(getComputedStyle(card).getPropertyValue('margin-trim')).toBe('none')
    expect(getComputedStyle(board).getPropertyValue('margin-trim')).toBe('none')
    expect(getComputedStyle(plainArticle).getPropertyValue('margin-trim')).toBe('none')
    expect(getComputedStyle(board).display).toBe('grid')
    expect(parseFloat(getComputedStyle(board).gap)).toBeGreaterThan(0)
    expect(getComputedStyle(article).padding).toBe('0px')
    expect(getComputedStyle(article).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(getComputedStyle(article).borderTopWidth).toBe('0px')
    expect(getComputedStyle(article).boxShadow).toBe('none')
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
    expect(identitiesFor(board)).toEqual(['Board'])
    expect(identitiesFor(card)).toEqual(['Card'])
    expect(identitiesFor(message)).toEqual(['MessageBoard', 'Board'])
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

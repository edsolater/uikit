import { runCommand } from '@/index'
import { flush } from 'solid-js'
import { render } from '@solidjs/web'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import '../../../css/uikit-root.css'
import ExampleDashboard, { exampleEntries } from './ExampleDashboard'
import { cssRoot, accentColorTheme, cssTokenName } from '@/style-system'
import { page } from 'vitest/browser'
import App from '../App'
import { componentBoundaries } from '@/components/tools/kit'

const runnerPath = `${window.location.pathname}${window.location.search}${window.location.hash}`
let dispose: (() => void) | undefined
let style: HTMLStyleElement

beforeEach(() => {
  style = document.createElement('style')
  style.id = 'css-root'
  document.head.append(style)
  cssRoot.mount()
})

afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
  style.remove()
  document.documentElement.removeAttribute('data-theme')
  window.history.replaceState(null, '', runnerPath)
})

describe('ExampleDashboard', () => {
  test('App 与 UIKitRoot 共用一个真实根，业务组合保持完整身份', () => {
    window.history.replaceState(null, '', '/examples')
    const host = document.body.appendChild(document.createElement('div'))
    dispose = render(() => <App />, host)
    const root = host.querySelector<HTMLElement>('.UIKitRoot')!
    expect(host.children).toHaveLength(1)
    expect(host.firstElementChild).toBe(root)
    expect(root.querySelector('.example-shell')).not.toBeNull()
    const boundaries = [...componentBoundaries].filter(boundary =>
      host.contains(boundary.start) && ['App', 'UIKitRoot'].includes(boundary.componentName),
    )
    expect(boundaries.map(boundary => boundary.componentName)).toEqual(['App', 'UIKitRoot'])
    for (const boundary of boundaries) {
      const range = document.createRange()
      range.setStartAfter(boundary.start)
      range.setEndBefore(boundary.end)
      expect(range.cloneContents().querySelectorAll('.UIKitRoot')).toHaveLength(1)
    }
    const dashboard = [...componentBoundaries].find(boundary =>
      boundary.componentName === 'ExampleDashboard' && root.contains(boundary.start),
    )
    expect(dashboard?.start.nextSibling).toBe(root.querySelector('.example-shell'))
    expect(dashboard?.end.previousSibling).toBe(root.querySelector('.example-shell'))
  })

  test('主页的列数与类别颜色由系统样式和实例数据共同决定', async () => {
    window.history.replaceState(null, '', '/examples')
    const host = document.body.appendChild(document.createElement('div'))
    dispose = render(() => <ExampleDashboard />, host)
    const list = document.querySelector<HTMLElement>('.example-list')!
    const shell = document.querySelector<HTMLElement>('.example-shell')!
    const ribbons = [
      ...document.querySelectorAll<HTMLElement>('.example-link-ribbon'),
    ]
    await page.viewport(1200, 800)
    expect(getComputedStyle(list).gridTemplateColumns.split(' ')).toHaveLength(
      6,
    )
    expect(
      new Set(ribbons.map(ribbon => getComputedStyle(ribbon).backgroundColor))
        .size,
    ).toBeGreaterThan(1)
    const initialBackground = getComputedStyle(shell).backgroundImage
    const initialPadding = getComputedStyle(shell).padding
    const initialGap = getComputedStyle(list).gap
    await page.viewport(1100, 800)
    expect(getComputedStyle(list).gridTemplateColumns.split(' ')).toHaveLength(4)
    await page.viewport(641, 800)
    expect(getComputedStyle(list).gridTemplateColumns.split(' ')).toHaveLength(4)
    expect(getComputedStyle(list).gap).toBe(initialGap)
    await page.viewport(640, 800)
    expect(getComputedStyle(list).gridTemplateColumns.split(' ')).toHaveLength(2)
    expect(getComputedStyle(shell).padding).not.toBe(initialPadding)
    expect(getComputedStyle(list).gap).not.toBe(initialGap)
    const accentName = cssTokenName(accentColorTheme)
    document.documentElement.style.setProperty(accentName, 'red')
    expect(getComputedStyle(shell).backgroundImage).not.toBe(initialBackground)
    document.documentElement.style.removeProperty(accentName)
    await page.viewport(500, 800)
    expect(getComputedStyle(list).gridTemplateColumns.split(' ')).toHaveLength(
      2,
    )
    await page.viewport(1280, 720)
    expect(getComputedStyle(list).gridTemplateColumns.split(' ')).toHaveLength(6)
    expect(getComputedStyle(shell).paddingBottom).toBe('96px')
    expect(getComputedStyle(list).gap).toBe(initialGap)
  })

  test('主页不预选详情，选择条目后写入可直达 URL', async () => {
    window.history.replaceState(null, '', '/examples')
    const host = document.body.appendChild(document.createElement('div'))
    dispose = render(() => <ExampleDashboard />, host)

    expect(document.querySelector('.example-home h1')?.textContent).toBe(
      'Examples',
    )
    expect(document.querySelectorAll('.example-link')).toHaveLength(
      exampleEntries.length,
    )
    expect(document.querySelectorAll('.example-link h2')).toHaveLength(
      exampleEntries.length,
    )
    expect(document.querySelectorAll('.example-link p')).toHaveLength(
      exampleEntries.length,
    )
    expect(document.querySelectorAll('.example-link-ribbon')).toHaveLength(
      exampleEntries.length,
    )
    expect(
      document.querySelectorAll('.example-link[data-thumbnail]'),
    ).toHaveLength(exampleEntries.length)
    expect(document.querySelectorAll('.example-link-thumbnail')).toHaveLength(
      exampleEntries.length,
    )
    const images = [
      ...document.querySelectorAll<HTMLImageElement>('.example-link-thumbnail'),
    ]
    for (const image of images) {
      image.loading = 'eager'
      await image.decode()
      expect(image.naturalWidth).toBeGreaterThan(0)
    }
    expect(new Set(images.map(image => image.src)).size).toBe(
      exampleEntries.length,
    )
    const asyncEntry = document.querySelector<HTMLAnchorElement>(
      'a[href="/examples/async-state"]',
    )!
    expect(asyncEntry.querySelector('h2')?.textContent).toBe('异步状态')
    expect(asyncEntry.querySelector('p')?.textContent).toBe(
      '由界面处理请求等待、完成与失败。',
    )

    const thumbnail = document.querySelector<HTMLElement>(
      '.example-link-thumbnail',
    )!
    const copy = document.querySelector<HTMLElement>('.example-link-copy')!
    const ribbons = [
      ...document.querySelectorAll<HTMLElement>('.example-link-ribbon'),
    ]
    expect(getComputedStyle(thumbnail).maskImage).toContain('linear-gradient')
    expect(getComputedStyle(copy).backgroundImage).toBe('none')
    expect(
      new Set(ribbons.map(ribbon => getComputedStyle(ribbon).backgroundColor))
        .size,
    ).toBe(6)

    expect(document.querySelector('.example-home-head p')).toBeNull()
    expect(document.querySelector('.example-category-nav')).toBeNull()
    expect(document.querySelector('.example-link-action')).toBeNull()
    expect(document.querySelector('.example-detail')).toBeNull()
    expect(document.querySelector('.example-home article')).toBeNull()

    document
      .querySelector<HTMLAnchorElement>('a[href="/examples/card"]')!
      .click()
    flush()

    expect(window.location.pathname).toBe('/examples/card')
    expect(document.querySelector('.example-detail h2')?.textContent).toBe(
      'Card',
    )
    expect(document.querySelectorAll('.example-link')).toHaveLength(0)

    const defaultCard =
      document.querySelector<HTMLElement>('.Card.example-card')!
    const smallCard = document.querySelector<HTMLElement>(
      '.card-example-item[data-size="small"]',
    )!
    const largeCard = document.querySelector<HTMLElement>(
      '.card-example-item[data-size="large"]',
    )!
    const softCard = document.querySelector<HTMLElement>(
      '.card-example-item[data-variant="soft"]',
    )!
    const solidCard = document.querySelector<HTMLElement>(
      '.card-example-item[data-variant="solid"]',
    )!
    expect(['block', 'flow-root']).toContain(
      getComputedStyle(defaultCard).display,
    )
    const firstItem = smallCard.querySelector('strong')!,
      nextItem = smallCard.querySelector('span')!
    expect(
      nextItem.getBoundingClientRect().top -
        firstItem.getBoundingClientRect().bottom,
    ).toBeGreaterThan(0)
    expect(
      Number.parseFloat(getComputedStyle(defaultCard).padding),
    ).toBeGreaterThan(0)
    expect(
      Number.parseFloat(getComputedStyle(largeCard).padding),
    ).toBeGreaterThan(Number.parseFloat(getComputedStyle(smallCard).padding))
    expect(getComputedStyle(softCard).backgroundColor).not.toBe(
      getComputedStyle(solidCard).backgroundColor,
    )
  })

  test('新增组件详情可直达、返回目录，并保留单一主要区域', async () => {
    const host = document.body.appendChild(document.createElement('div'))
    window.history.replaceState(null, '', '/examples/flex')
    dispose = render(() => <ExampleDashboard />, host)
    for (const id of [
      'flex',
      'grid',
      'field',
      'navigation-region',
      'link',
      'page',
      'text-area',
      'select',
      'checkbox',
      'details',
      'message-board',
      'text',
      'heading',
      'label',
      'table',
      'database',
      'loop',
      'component-identity-marker',
      'component-identity-marker-structure-view-trigger',
    ]) {
      window.history.replaceState(null, '', `/examples/${id}`)
      window.dispatchEvent(new PopStateEvent('popstate'))
      flush()
      expect(
        document.querySelector('.example-detail')?.textContent?.trim().length,
      ).toBeGreaterThan(20)
      expect(document.querySelector('.example-missing')).toBeNull()
      expect(document.querySelectorAll('main, [role="main"]')).toHaveLength(1)
      if (id === 'loop') {
        await expect
          .poll(() => document.querySelector('.Loop')?.textContent)
          .toContain('核对结构')
        await Promise.all(
          document
            .getAnimations()
            .map(animation => animation.finished.catch(() => {})),
        )
      }
    }
    document.querySelector<HTMLAnchorElement>('.example-back')!.click()
    flush()
    expect(window.location.pathname).toBe('/examples')
    expect(document.querySelectorAll('.example-link')).toHaveLength(
      exampleEntries.length,
    )
  })

  test('目录区分通用内容容器与具有独立语义的组件', () => {
    window.history.replaceState(null, '', '/examples')
    const host = document.body.appendChild(document.createElement('div'))
    dispose = render(() => <ExampleDashboard />, host)
    expect(
      host.querySelector('a[href="/examples/content"] .example-link-ribbon')
        ?.textContent,
    ).toContain('Component')
    const semanticLinks = [...host.querySelectorAll('.example-link')].filter(
      link =>
        link
          .querySelector('.example-link-ribbon')
          ?.textContent?.startsWith('语义组件'),
    )
    expect(
      semanticLinks.map(link => link.querySelector('h2')?.textContent),
    ).toEqual(['Article', 'Section 与 Panel', 'Divider'])
  })

  test('Keyboard 示例按提示计数，长按 Enter 不会越过清零确认', () => {
    window.history.replaceState(null, '', '/examples/keyboard')
    const host = document.body.appendChild(document.createElement('div'))
    dispose = render(() => <ExampleDashboard />, host)
    const card = host.querySelector<HTMLElement>('[aria-label="快捷键计数器"]')!
    card.focus()
    const press = (key: string, options?: KeyboardEventInit) => {
      card.dispatchEvent(new KeyboardEvent('keydown', { key, ...options }))
      flush()
    }
    press('ArrowUp')
    press('ArrowUp', { shiftKey: true })
    expect(card.textContent).toContain('11')
    press('Enter')
    press('Enter', { repeat: true })
    press('ArrowRight')
    expect(card.textContent).toContain('确认清零')
    expect(card.textContent).toContain('11')
    press('Escape')
    press('ArrowRight')
    expect(card.textContent).toContain('12')
    press('Enter')
    press('Enter')
    press('Enter', { repeat: true })
    expect(card.textContent).toContain('请求清零')
    expect(card.querySelector('strong')?.textContent).toBe('0')
  })

  test('Markdown 详情按场景展示代码原文与本地文件，切换原文不改变文件内容', () => {
    window.history.replaceState(null, '', '/examples/markdown')
    const host = document.body.appendChild(document.createElement('div'))
    dispose = render(() => <ExampleDashboard />, host)

    const headings = [...host.querySelectorAll('.example-detail .HeadingRegion > h1')].map(
      node => node.textContent,
    )
    expect(headings).toContain('基础用法：直接提供原文')
    expect(headings).toContain('渲染 Markdown 文件')
    const documents = host.querySelectorAll('.Markdown')
    expect(documents).toHaveLength(3)
    expect(documents[0].querySelector('h2')?.textContent).toBe('认识 Markdown')
    // 自定义渲染器使用自动层级的 Title，独立示例没有 Content 祖先。
    expect(documents[1].querySelector('h1.Heading')?.textContent).toBe(
      '自定义标题：认识 Markdown',
    )
    expect(documents[2].querySelector('h3')?.textContent).toBe(
      '文件中的阅读指南',
    )
    expect(documents[2].querySelectorAll('tbody tr')).toHaveLength(2)

    const switchButton = [
      ...host.querySelectorAll<HTMLButtonElement>('button'),
    ].find(button => button.textContent === '切换原文')!
    switchButton.click()
    flush()
    expect(documents[0].textContent).toContain('原文已经更新')
    expect(documents[1].textContent).toContain('自定义标题：原文已经更新')
    expect(documents[2].querySelector('h3')?.textContent).toBe(
      '文件中的阅读指南',
    )
  })

  test('Content 示例以通用根组织信息，Article 示例保留独立文章语义', () => {
    window.history.replaceState(null, '', '/examples/content')
    const host = document.body.appendChild(document.createElement('div'))
    dispose = render(() => <ExampleDashboard />, host)

    const content = host.querySelector('.example-detail div.Content')!
    expect(content.querySelector('h1')?.textContent).toBe('本周研究结果')
    window.history.pushState(null, '', '/examples/article')
    window.dispatchEvent(new PopStateEvent('popstate'))
    flush()
    const article = host.querySelector('.example-detail article.Article')!
    expect(article.querySelector('h1')?.textContent).toBe('复核记录')
    expect(article.parentElement?.matches('.Card')).toBe(true)
    expect(parseFloat(getComputedStyle(article.parentElement!).padding)).toBeGreaterThan(0)
    const articleStyle = getComputedStyle(article)
    expect(articleStyle.padding).toBe('0px')
    expect(articleStyle.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(articleStyle.borderTopStyle).toBe('none')
    expect(articleStyle.borderRadius).toBe('0px')
  })
  test('研究结果示例区分具名主题章节与辅助区域', () => {
    window.history.replaceState(null, '', '/examples/section-and-panel')
    const host = document.body.appendChild(document.createElement('div'))
    dispose = render(() => <ExampleDashboard />, host)

    const section = host.querySelector('.example-detail section.Section.Content')
    const panel = host.querySelector('.example-detail aside.Panel')
    expect(section?.getAttribute('aria-label')).toBe('复核结果')
    expect(section?.querySelector('h1')?.textContent).toBe('复核结果')
    expect(panel?.getAttribute('aria-label')).toBe('统计口径')
    expect(panel?.classList.contains('Content')).toBe(false)
    expect(panel?.querySelector('h1')?.textContent).toBe('统计口径')
    expect(section?.parentElement?.matches('.Flex')).toBe(true)
    expect(section?.parentElement).toBe(panel?.parentElement)
  })

  test('详情 URL 可以直接打开并跟随浏览历史变化', () => {
    window.history.replaceState(null, '', '/examples/droppable')
    const host = document.body.appendChild(document.createElement('div'))
    dispose = render(() => <ExampleDashboard />, host)

    expect(document.querySelector('.example-detail h2')?.textContent).toBe(
      'Droppable',
    )

    window.history.replaceState(null, '', '/examples/drag-and-drop')
    window.dispatchEvent(new PopStateEvent('popstate'))
    flush()

    expect(document.querySelector('.example-detail h2')?.textContent).toBe(
      'Drag and Drop 分组',
    )

    window.history.replaceState(null, '', '/examples/missing-example')
    window.dispatchEvent(new PopStateEvent('popstate'))
    flush()
    expect(host.querySelector('.example-missing')?.textContent).toContain('missing-example')

    window.history.replaceState(null, '', '/examples')
    window.dispatchEvent(new PopStateEvent('popstate'))
    flush()
    expect(host.querySelector('.example-home')).not.toBeNull()
  })

  test('Draggable 实际拖动期间 Card 始终不使用 Blur', () => {
    window.history.replaceState(null, '', '/examples/draggable')
    const host = document.body.appendChild(document.createElement('div'))
    dispose = render(() => <ExampleDashboard />, host)

    const shell = document.querySelector<HTMLElement>('.example-shell')!
    const card = document.querySelector<HTMLElement>('.Card.example-card')!
    const source = document.querySelector<HTMLElement>(
      '.drag-drop-example-card',
    )!
    Object.assign(source, {
      setPointerCapture: () => undefined,
      hasPointerCapture: () => true,
      releasePointerCapture: () => undefined,
    })

    const lightBackground = getComputedStyle(card).backgroundColor
    const initialFilter = getComputedStyle(card).backdropFilter
    expect(getComputedStyle(shell).backgroundImage).toContain('radial-gradient')
    expect(getComputedStyle(shell).filter).toBe('none')
    expect(initialFilter).toContain('saturate(1.12)')
    expect(initialFilter).not.toContain('blur(')
    expect(getComputedStyle(card).borderStyle).toBe('solid')
    expect(getComputedStyle(card).boxShadow).not.toBe('none')

    document.documentElement.dataset.theme = 'dark'
    expect(getComputedStyle(card).backgroundColor).not.toBe(lightBackground)

    source.dispatchEvent(pointerEvent('pointerdown', 21, 20, 30))
    flush()
    expect(source.getAttribute('data-interacting')).toBe('true')
    expect(source.classList.contains('top-layer')).toBe(true)
    expect(getComputedStyle(card).backdropFilter).toBe(initialFilter)

    window.dispatchEvent(pointerEvent('pointermove', 21, 52, 74))
    flush()
    expect(getComputedStyle(source).translate).toBe('32px 44px')
    expect(getComputedStyle(card).backdropFilter).toBe(initialFilter)
    expect(getComputedStyle(card).backdropFilter).not.toContain('blur(')

    window.dispatchEvent(pointerEvent('pointerup', 21, 52, 74))
    flush()
    expect(source.hasAttribute('data-interacting')).toBe(false)
    expect(source.classList.contains('top-layer')).toBe(false)
    expect(getComputedStyle(card).backdropFilter).toBe(initialFilter)
  })
})

function pointerEvent(
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  pointerId: number,
  clientX: number,
  clientY: number,
): PointerEvent {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    pointerId,
    clientX,
    clientY,
  })
}

/** 目录中直接展示静态内容的页面。 */
const displayOnly = new Set([
  'uikit-root', 'content', 'icon', 'article', 'section-and-panel', 'divider',
  'piv-structure', 'message-board', 'heading',
])

/** 这些示例仍有交互，原始宿主缺少可寻址的方法。 */
const missingOperations: Record<string, string> = {
  'async-state': '完成或拒绝请求的原生按钮没有 Kit 实例',
  focusable: '示例中的焦点目标由 Piv 承载',
  color: '主题切换使用原生单选框',
  draggable: '拖动源由 Piv 承载，只有指针手势',
  droppable: '接收区没有指令式交付入口',
  'drag-and-drop': '分组拖放没有源到接收方的语义操作',
}

test('用公开命令逐页打开原有示例，验证业务反馈并记录欠定义的操作', async () => {
  window.history.replaceState(null, '', '/examples')
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => <App />, host)
  for (const { id } of exampleEntries) {
    const path = '/examples/' + id
    await runCommand('ExampleDashboard.navigate', [path])
    flush()
    expect(window.location.pathname).toBe(path)
    const detail = host.querySelector<HTMLElement>('.example-detail')!
    expect(detail, id).not.toBeNull()
    const buttons = detail.querySelectorAll('button')
    const input = detail.querySelector('input')
    const text = () => detail.innerText
    const command = async (expression: string, args: unknown[] = []) => {
      await runCommand(expression, args)
      flush()
    }
    const open = () => detail.querySelector(':popover-open') !== null
    switch (id) {
      case 'tabs':
        await command('Tabs.Tab[1].select')
        expect(text()).toContain('剩余一项正在验证')
        break
      case 'keyboard':
        await command('Button.click')
        expect(text()).toMatch(/上次保存\s*0/)
        break
      case 'navigation':
        await command('Button[1].click')
        expect(buttons[1].getAttribute('aria-current')).toBe('location')
        break
      case 'menu':
        await command('Button[0].showPopover')
        expect(open()).toBe(true)
        await command('Card[0].Card[0].select', ['创建副本'])
        expect(text()).toMatch(/最近选择\s*创建副本/)
        await expect.poll(open).toBe(false)
        break
      case 'markdown':
        await command('Button.click')
        expect(text()).toContain('原文已经更新')
        break
      case 'card':
        await command('Card.Card[0].focus')
        expect(document.activeElement?.classList.contains('card-example-item')).toBe(true)
        break
      case 'status-light':
        await command('Button.click')
        expect(text()).toContain('项目已就绪')
        break
      case 'button': {
        const path = 'Card[0].Content.Button'
        await command(path + '[3].click')
        expect(buttons[0].getAttribute('aria-busy')).toBe('true')
        await command(path + '[4].click')
        expect(buttons[0].hasAttribute('aria-busy')).toBe(false)
        await command(path + '[0].setStatus', ['loading', true])
        expect(buttons[0].getAttribute('aria-busy')).toBe('true')
        await runCommand(path + '[0].setStatus', { args: ['loading', false] })
        flush()
        expect(buttons[0].hasAttribute('aria-busy')).toBe(false)
        break
      }
      case 'menu-component':
        await command('Menu[0].open')
        expect(open()).toBe(true)
        await command('Menu[0].select', ['创建副本'])
        expect(text()).toMatch(/最近选择\s*创建副本/)
        await expect.poll(open).toBe(false)
        break
      case 'input':
        await command('Field[0].Input.focus')
        expect(document.activeElement).toBe(detail.querySelector('[placeholder="默认输入框"]'))
        break
      case 'number-input':
        await command('NumberInput[0].stepUp')
        expect(input?.value).toBe('2.6')
        await command('NumberInput[1].stepDown')
        await command('NumberInput[1].commit')
        expect(text()).toContain('已提交的偏移量 -26')
        break
      case 'popover':
        await command('Button.showPopover')
        expect(open()).toBe(true)
        await command('Card.Card.hidePopover')
        await expect.poll(open).toBe(false)
        break
      case 'flow':
        await command('TextArea.input', ['流程'])
        expect(detail.querySelector('textarea')?.value).toBe('流程')
        break
      case 'frosted-acrylic':
      case 'database':
        await command('Button[1].click')
        expect(buttons[1].getAttribute('aria-pressed')).toBe('true')
        break
      case 'use-document-title':
        await command('Button.click')
        expect(document.title).toBe('Button Preview')
        break
      case 'flex':
        await command('Button[0].click')
        expect(getComputedStyle(buttons[1].parentElement!).flexDirection).toBe('column')
        break
      case 'grid':
        await command('Button[0].click')
        expect(getComputedStyle(detail.querySelector('.Grid')!).gridTemplateColumns.split(' ')).toHaveLength(1)
        break
      case 'field':
        await command('Field[1].Input.focus')
        expect(document.activeElement).toBe(detail.querySelectorAll('input')[1])
        break
      case 'navigation-region':
      case 'link':
        await command(id === 'link' ? 'Link[0].click' : 'Link[1].click')
        expect(decodeURIComponent(location.hash)).toBe(id === 'link' ? '#链接目标' : '#边界')
        break
      case 'page':
        await command('Checkbox.toggle')
        expect(input?.checked).toBe(false)
        expect(text()).not.toContain('项目概览')
        break
      case 'text-area':
        await command('TextArea.input', ['检查'])
        expect(text()).toContain('已输入 2 个字符')
        break
      case 'select':
        await command('Select.select', ['running'])
        expect(text()).toContain('当前阶段：进行中')
        break
      case 'checkbox':
        await command('Checkbox.toggle')
        expect(input?.checked).toBe(true)
        expect(text()).toContain('核对已确认')
        break
      case 'details':
        await command('Details.close')
        expect(detail.querySelector('details')?.open).toBe(false)
        await command('Details.open')
        expect(detail.querySelector('details')?.open).toBe(true)
        break
      case 'text':
        await command('Button[1].click')
        expect(text()).toContain('本次阅读完成')
        break
      case 'help':
      case 'label':
        await command(id === 'help' ? 'Help[0].show' : 'Label[0].Help.show')
        expect(open()).toBe(true)
        break
      case 'stable-cell':
        await command('Button[0].click')
        expect(text()).toContain('第 6 段')
        break
      case 'table':
        await expect.poll(() => detail.querySelector('[aria-label="查看项目 1的进度"]')).not.toBeNull()
        await command('Database[1].TableCell[1].select')
        expect(text()).toContain('已选择项目 1')
        break
      case 'loop':
        await command('Button[0].click')
        await expect.poll(text).toContain('新增检查')
        break
      case 'component-identity-marker':
        await command('Button.click')
        expect(text()).toContain('关闭组件定位框')
        break
      case 'component-identity-marker-structure-view-trigger':
        await command('Card.Button.click')
        expect(text()).toContain('已操作 1 次')
        break
      default:
        expect(displayOnly.has(id) || !!missingOperations[id], id).toBe(true)
    }
  }
  await runCommand('ExampleDashboard.navigate', ['/examples'])
  flush()
  expect(host.querySelectorAll('.example-link')).toHaveLength(exampleEntries.length)
})

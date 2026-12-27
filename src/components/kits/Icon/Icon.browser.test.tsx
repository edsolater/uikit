/** 检查单路径 SVG 绘制、响应式图形及其真实组件边界。 */
import { expect, test } from 'vitest'
import { Flex, Grid, Icon, Text, Heading, UIKitRoot, settings, type IconShape } from '@/components'
import { componentBoundaries } from '@/components/tools/kit'
import { createState, flush, render } from '@/foundation'
import { compileCSS, contextDisplay, cssRoot, cssTokenName, rules } from '@/style-system'

test('按照文字字号和颜色绘制单条路径，并随图形和填充选择更新', () => {
  const host = document.body.appendChild(document.createElement('div'))
  host.style.fontSize = '20px'
  host.style.color = 'rgb(25, 65, 105)'
  cssRoot.mount({ createHost: true })
  const shape = createState<IconShape>(settings)
  const filled = createState(false)
  const dispose = render(() => <Icon shape={shape} filled={filled} />, host)
  const boundary = [...componentBoundaries].find(entry => entry.componentName === 'Icon' && host.contains(entry.start))

  try {
    const wrapper = host.firstElementChild!
    const svg = wrapper.querySelector('svg')!
    const path = svg.querySelector('path')!
    expect(wrapper).toBeInstanceOf(HTMLSpanElement)
    expect(wrapper.children).toHaveLength(1)
    expect(svg.parentElement).toBe(wrapper)
    expect(svg).toBeInstanceOf(SVGSVGElement)
    expect(path).toBeInstanceOf(SVGPathElement)
    expect(svg.children).toHaveLength(1)
    expect(svg.getAttribute('viewBox')).toBe(settings.viewBox)
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    expect(svg.getBoundingClientRect().width).toBe(20)
    expect(svg.getBoundingClientRect().height).toBe(20)
    expect(getComputedStyle(path).fill).toBe('rgb(25, 65, 105)')
    expect(path.getAttribute('d')).toBe(settings.outline)
    expect(boundary?.start.nextSibling).toBe(wrapper)
    expect(boundary?.end.previousSibling).toBe(wrapper)

    filled.set(true)
    flush()
    expect(path.getAttribute('d')).toBe(settings.filled)

    shape.set({ viewBox: '0 0 10 10', outline: 'M1 1 H9 V9 Z' })
    flush()
    expect(svg.getAttribute('viewBox')).toBe('0 0 10 10')
    expect(path.getAttribute('d')).toBe('M1 1 H9 V9 Z')
    expect(host.firstElementChild).toBe(wrapper)
    expect(wrapper.firstElementChild).toBe(svg)
    expect(host.querySelector('svg path')).toBe(path)
  } finally {
    dispose()
    host.remove()
  }

  expect([...componentBoundaries]).not.toContain(boundary)
})

test('Icon 宽高按周围字号就近取档，24px 后切换为 8px 档距', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const dispose = render(() => <UIKitRoot><Icon shape={settings} /></UIKitRoot>, host)
  try {
    const svg = host.querySelector('svg')!
    const cases = [
      [12.8, 16], [17.9, 16], [18, 20], [21.9, 20], [22, 24], [24, 24],
      [27.9, 24], [28, 32], [35.9, 32], [36, 40], [44, 48],
    ]
    for (const [fontSize, size] of cases) {
      host.style.fontSize = `${fontSize}px`
      const { width, height } = svg.getBoundingClientRect()
      expect([width, height], `${fontSize}px 字号`).toEqual([size, size])
    }
  } finally {
    dispose()
    host.remove()
  }
})

test('Text 内的 Icon 与提示文字同行居中并继承颜色', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const portLabel = createState('端口 500')
  const dispose = render(
    () => <UIKitRoot><Text inline tone="hint">{portLabel} <Icon shape={settings} /></Text></UIKitRoot>,
    host,
  )
  try {
    const text = host.querySelector('.Text')!
    const icon = text.querySelector(':scope > .Icon')!
    expect(text.firstChild?.textContent?.trim()).toBe('端口 500')
    expect(getComputedStyle(icon).display).toBe('inline-block')
    expect(getComputedStyle(icon.querySelector('path')!).fill).toBe(getComputedStyle(text).color)
    const textRange = document.createRange()
    textRange.selectNodeContents(text.firstChild!)
    const letters = textRange.getBoundingClientRect()
    const graphic = icon.getBoundingClientRect()
    const centerOffset = (graphic.top + graphic.height / 2) - (letters.top + letters.height / 2)
    expect(Math.abs(centerOffset)).toBeLessThanOrEqual(2)
    portLabel.set('端口 501')
    flush()
    expect(text.textContent?.trim()).toBe('端口 501')
    expect(text.querySelector(':scope > .Icon')).toBe(icon)
  } finally {
    dispose()
    host.remove()
  }
})

test('顶层 Heading 提供行内环境，Flex 和 Grid 重设后内层 Heading 可再次提供', () => {
  /** 用允许流式内容的元素发布行内环境，不把布局容器塞入原生标题。 */
  const inlineEnvironment = rules('.IconInlineEnvironment', [contextDisplay, 'inline-block'])

  /** 独立验证根默认值、顶层 Heading 和两个布局容器中的环境变化。 */
  const host = document.body.appendChild(document.createElement('div'))

  /** 图标放在普通容器中，避免直系弹性或网格子项的块化掩盖显示差异。 */
  const dispose = render(
    () => (
      <UIKitRoot>
        <Icon shape={settings} />
        <Heading><Icon shape={settings} />项目设置</Heading>
        <div class="IconInlineEnvironment">
          <Icon shape={settings} />
          {[Flex, Grid].map(Layout => (
            <Layout>
              <div><Icon shape={settings} /></div>
              <Heading><Icon shape={settings} />高级设置</Heading>
            </Layout>
          ))}
        </div>
      </UIKitRoot>
    ),
    host,
  )

  try {
    /** 各位置图标的真实显示，不依赖生成的自定义属性名。 */
    const icons = [...host.querySelectorAll('.Icon')]
    expect(icons.map(icon => getComputedStyle(icon).display)).toEqual([
      'block', 'inline-block', 'inline-block', 'block', 'inline-block', 'block', 'inline-block',
    ])
    expect(getComputedStyle(host.querySelector('.Flex')!).display).toBe('flex')
    expect(getComputedStyle(host.querySelector('.Grid')!).display).toBe('grid')
    expect(icons.every(icon => getComputedStyle(icon.firstElementChild!).display === 'block')).toBe(true)
  } finally {
    dispose()
    host.remove()
    inlineEnvironment.remove()
  }
})

test('生产样式把默认值发布在 root，消费处裸引用，提供方只声明环境值', () => {
  const css = compileCSS()

  /** 按花括号深度收集同名选择器的完整规则块；同名多块时全部拼接。 */
  const blockOf = (selector: string) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const blocks: string[] = []
    for (const match of css.matchAll(new RegExp(`${escaped}\\s*\\{`, 'g'))) {
      const start = (match.index ?? 0) + match[0].length
      let depth = 1
      let index = start
      while (index < css.length && depth > 0) {
        if (css[index] === '{') depth++
        else if (css[index] === '}') depth--
        index++
      }
      blocks.push(css.slice(start, index - 1))
    }
    return blocks.join('\n')
  }

  /** 消费处直接引用具名 Token，编译为裸 var()，不携带本地默认声明。 */
  const iconBlock = blockOf('.Icon')
  expect(iconBlock).toContain(`display: ${contextDisplay.toCSSString()};`)
  expect(iconBlock).not.toContain(`${cssTokenName(contextDisplay)}:`)

  /** 默认值按 root 地址发布，无提供方时由所有后代继承。 */
  const rootBlocks = blockOf(':root')
  expect(rootBlocks).toContain(`${cssTokenName(contextDisplay)}: block;`)
  expect(contextDisplay.address).toBe(':root')

  /** 提供方在自身规则用 Token 目标声明发布环境值。 */
  const textSelector = ':is(.Text, .Value)'
  const providers = [
    [textSelector, 'inline-block'],
    ['.Heading', 'inline-block'],
    ['.Flex', 'block'],
    ['.Grid', 'block'],
  ] as const
  for (const [selector, value] of providers) {
    const block = blockOf(selector)
    expect(block, selector).toContain(`${cssTokenName(contextDisplay)}: ${value};`)
    /** 环境值只写入变量，不成为提供方自身的 display。 */
    expect(block, selector).not.toContain(`display: ${contextDisplay.toCSSString()}`)
  }

  /** Text 和 Heading 没有自己的 display；Flex 和 Grid 保留自己的布局值。 */
  expect(blockOf(textSelector)).not.toMatch(/^\s*display\s*:/m)
  expect(blockOf('.Text')).not.toMatch(/^\s*display\s*:/m)
  expect(blockOf('.Heading')).not.toMatch(/^\s*display\s*:/m)
  expect(blockOf('.Flex')).toContain('display: flex;')
  expect(blockOf('.Grid')).toContain('display: grid;')
})

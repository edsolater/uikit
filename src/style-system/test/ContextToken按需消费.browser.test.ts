/**
 * 验证普通具名 Token 约定如何表达后代样式环境。
 *
 * 检查显示方式、可收缩文字的保留宽度与点击反馈怎样采用祖先提供的值。
 *
 * 确认局部选择只影响采用它的声明，退出局部环境后恢复外层选择。
 */
import { expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
  baseSpace, clickable, compileCSS, contextDisplay, isToken,
  rules, shrinkableText, shrinkableTextMinWidth, size,
} from '..'

test('Context Display 是具名普通 Token', () => {
  expect(isToken(contextDisplay)).toBe(true)
  expect(contextDisplay.name).toBe('context-display')
})

test('提供方只发布环境，消费方直接引用，不消费的后代保持自身默认', () => {
  /** 将环境发布和显示选择分别登记到公开样式表。 */
  const declarations = [
    rules('.ContextProvider', [contextDisplay, 'inline-block']),
    rules('.ContextConsumer', { display: contextDisplay }),
  ]

  /** 同时承载有提供者和无提供者的样式夹具。 */
  const host = document.body.appendChild(document.createElement('div'))

  try {
    host.innerHTML = `
      <style></style>
      <div class="ContextProvider">
        <span class="ContextConsumer"></span>
        <span class="ContextNonConsumer"></span>
      </div>
      <span class="ContextConsumer ContextOutside"></span>
    `

    /** 公开登记入口编译的实际 CSS。 */
    const css = compileCSS()
    host.querySelector('style')!.textContent = css

    /** 查询指定节点的实际显示方式。 */
    const computedDisplay = (selector: string) => getComputedStyle(host.querySelector(selector)!).display

    /** 提供方自身的布局由它自己的规则决定，不受环境值影响。 */
    expect(computedDisplay('.ContextProvider')).toBe('block')
    /** 后代消费方取得提供值。 */
    expect(computedDisplay('.ContextProvider .ContextConsumer')).toBe('inline-block')
    /** 不消费的后代保持元素自身默认，span 仍是 inline。 */
    expect(computedDisplay('.ContextNonConsumer')).toBe('inline')
    /** 无提供者时消费方取得 root 发布的默认值。 */
    expect(computedDisplay('.ContextOutside')).toBe('block')

    /** 提供方规则只声明环境变量，没有 `display` 属性。 */
    const providerBlock = css.match(/\.ContextProvider\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(providerBlock).toContain('--context-display: inline-block;')
    expect(providerBlock).not.toMatch(/^\s*display\s*:/m)

    /** root 块发布默认值。 */
    expect(css).toMatch(/:root\s*\{[^}]*--context-display:\s*block;/)

    /** 消费规则只读取变量，不重复声明它。 */
    const consumerBlock = css.match(/\.ContextConsumer\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(consumerBlock).toContain('display: var(--context-display);')
    expect(consumerBlock).not.toContain('--context-display:')
  } finally {
    declarations.forEach(declaration => declaration.remove())
    host.remove()
  }
})

test('承载区与可收缩文字沿用所在区域的保留宽度，各自按字号换算', () => {
  const declarations = [
    rules('.ReadingPane', [shrinkableTextMinWidth, '3em']),
    rules('.CompactPane', [shrinkableTextMinWidth, '2em']),
    rules('.TitleRegion', size({ minWidth: shrinkableTextMinWidth })),
    rules('.Title', shrinkableText),
  ]
  const pane = document.body.appendChild(document.createElement('div'))
  const section = pane.appendChild(document.createElement('div'))
  const region = section.appendChild(document.createElement('div'))
  const title = region.appendChild(document.createElement('div'))
  const outside = document.body.appendChild(document.createElement('div'))
  const style = document.head.appendChild(document.createElement('style'))
  try {
    region.className = 'TitleRegion'
    title.className = outside.className = 'Title'
    region.style.fontSize = '10px'
    title.style.fontSize = outside.style.fontSize = '16px'
    style.textContent = compileCSS()
    const regionCss = getComputedStyle(region)
    const titleCss = getComputedStyle(title)
    expect(titleCss.minWidth).toBe('24px')

    pane.className = 'ReadingPane'
    expect(getComputedStyle(section).minWidth).toBe('0px')
    expect(regionCss.minWidth).toBe('30px')
    expect(titleCss.minWidth).toBe('48px')
    expect(regionCss.textOverflow).toBe('clip')
    expect(titleCss.textOverflow).toBe('ellipsis')
    expect(getComputedStyle(outside).minWidth).toBe('24px')

    section.className = 'CompactPane'
    expect(regionCss.minWidth).toBe('20px')
    expect(titleCss.minWidth).toBe('32px')
    section.className = ''
    expect(titleCss.minWidth).toBe('48px')
    pane.className = ''
    expect(titleCss.minWidth).toBe('24px')
  } finally {
    declarations.forEach(declaration => declaration.remove())
    pane.remove()
    outside.remove()
    style.remove()
  }
})

test('焦点轮廓沿用区域间距，键盘焦点仍由按钮自身决定', async () => {
  const declarations = [
    rules('.ActionArea', [baseSpace, '16px']),
    rules('.Action', clickable({ focusColor: 'blue' })),
  ]
  const area = document.body.appendChild(document.createElement('div'))
  const button = area.appendChild(document.createElement('button'))
  const style = document.head.appendChild(document.createElement('style'))
  try {
    area.className = 'ActionArea'
    button.className = 'Action'
    style.textContent = compileCSS()
    const css = getComputedStyle(button)
    expect(css.outlineStyle).toBe('none')
    await userEvent.tab()
    expect(css.outlineStyle).toBe('solid')
    const offset = parseFloat(css.outlineOffset)
    area.className = ''
    expect(parseFloat(css.outlineOffset)).toBeLessThan(offset)
  } finally {
    declarations.forEach(declaration => declaration.remove())
    area.remove()
    style.remove()
  }
})

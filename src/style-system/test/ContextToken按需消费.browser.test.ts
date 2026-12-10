/**
 * 验证普通具名 Token 约定如何表达后代样式环境。
 *
 * 提供方只发布变量，不改变自身 `display`；消费方直接引用同一 Token。
 *
 * 同时检查没有提供者时的 root 默认值，以及消费规则是否保持只读。
 */
import { expect, test } from 'vitest'
import { compileCSS, contextDisplay, isToken, rules, token } from '..'

test('Context Display 是具名普通 Token', () => {
  expect(isToken(contextDisplay)).toBe(true)
  expect(contextDisplay.name).toBe('context-display')
})

test('提供方只发布环境，消费方直接引用，不消费的后代保持自身默认', () => {
  /** 由测试提供者发布的显示环境，默认值发布在 root。 */
  const display = token('block', {
    name: 'context-test-display',
    address: ':root',
  })

  /** 将环境发布和显示选择分别登记到公开样式表。 */
  const declarations = [rules('.ContextProvider', [display, 'inline-block']), rules('.ContextConsumer', { display })]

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
    expect(providerBlock).toContain('--context-test-display: inline-block;')
    expect(providerBlock).not.toMatch(/^\s*display\s*:/m)

    /** root 块发布默认值。 */
    expect(css).toMatch(/:root\s*\{[^}]*--context-test-display:\s*block;/)

    /** 消费规则只读取变量，不重复声明它。 */
    const consumerBlock = css.match(/\.ContextConsumer\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(consumerBlock).toContain('display: var(--context-test-display);')
    expect(consumerBlock).not.toContain('--context-test-display:')
  } finally {
    declarations.forEach(declaration => declaration.remove())
    host.remove()
  }
})

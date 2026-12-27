/**
 * Token 的 CSS 引用编译契约。
 *
 * 验证普通默认值、嵌套 Token 和状态内容遵循相同的引用规则。
 *
 * 即使显示颜色恰好相同，来源被替换为定义内容也必须使测试失败。
 */
import '../pieces/tokens/context'
import { token } from '../token'
import { expect, test } from 'vitest'
import { compileRules } from '../css-root'

test('显式根地址的默认内容在根声明，使用处仅引用名称', () => {
  const paperColor = token('white', {
    name: 'contract-root-paper-color',
    address: ':where(:root)',
  })
  const css = compileRules([[['.Paper'], 'color', paperColor]])

  expect(css).toMatch(/:root\)?\s*\{[^}]*--contract-root-paper-color:\s*white\s*;/)
  expect(css).toMatch(/color:\s*var\(\s*--contract-root-paper-color\s*\)\s*;/)
})

test('默认内容是另一 Token 时声明保留来源引用，使用处不展开链', () => {
  const paperColor = token('white', 'contract-chain-paper-color')
  const canvasColor = token(paperColor, 'contract-chain-canvas-color')
  const css = compileRules([[['.Canvas'], 'background-color', canvasColor]])

  expect(css).toMatch(
    /--contract-chain-canvas-color:\s*var\(\s*--contract-chain-paper-color\s*\)\s*;/,
  )
  expect(css).toMatch(
    /background-color:\s*var\(\s*--contract-chain-canvas-color\s*\)\s*;/,
  )
})

test.each([false, true])(
  '状态内容保留来源引用，不替换为来源定义；来源有自身状态：%s',
  sourceHasState => {
    const paperColor = token('white', {
      name: `contract-paper-color-${sourceHasState}`,
      state: sourceHasState ? { hover: 'black' } : undefined,
    })
    const canvasColor = token('gray', {
      name: `contract-canvas-color-${sourceHasState}`,
      state: { hover: paperColor },
    })
    const css = compileRules([[['.Canvas'], 'background-color', canvasColor]])

    expect(css).toContain(`--${canvasColor.name}: if(style(--hover: 1): var(--${paperColor.name}); else: gray);`)
    expect(css).toContain(`--${paperColor.name}: ${sourceHasState ? 'if(style(--hover: 1): black; else: white)' : 'white'};`)
  },
)

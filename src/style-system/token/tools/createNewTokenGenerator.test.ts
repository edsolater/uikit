/** 生成器的自动名称、统一地址与 Token 内容配置。 */
import { expect, expectTypeOf, test } from 'vitest'
import { compileRules } from '../../css-root'
import { token } from '../core'
import { createNewTokenGenerator } from './createNewTokenGenerator'

test('生成器以前缀和独立编号命名，不继承来源名称且状态独立', () => {
  const buttonToken = createNewTokenGenerator({
    prefixName: 'button',
    address: '.NamedButton',
  })
  const source = token('red', { name: 'brand-color', address: ':root' })
  const hovered = token(0, 'generator-hover')
  const first = buttonToken(source, { state: { [hovered]: 'blue' } })
  const second = buttonToken(source, { state: { [hovered]: 'green' } })
  expect(first.name).toMatch(/^button-.+/)
  expect(first.name).not.toContain('brand-color')
  expect(second.name).toMatch(/^button-.+/)
  expect(second.name).not.toContain('brand-color')
  expect(new Set([first.name, second.name]).size).toBe(2)
  const css = compileRules([
    [['.NamedButton'], 'color', first],
    [['.NamedButton'], 'background-color', second],
  ])
  expect(css).toContain(`--${first.name}: if(style(--generator-hover: 1): blue; else: var(--brand-color));`)
  expect(css).toContain(`--${second.name}: if(style(--generator-hover: 1): green; else: var(--brand-color));`)
  expect(css).toContain(`color: var(--${first.name});`)
  expect(css).toContain(`background-color: var(--${second.name});`)
  expect(css.match(/style\(--generator-hover: 1\)/g)).toHaveLength(2)
})

test('统一地址保留来源引用，来源与局部条件分别在各自地址选值', () => {
  const hovered = token(0, 'generator-source-hover')
  const active = token(0, 'generator-active')
  const source = token('8px', {
    name: 'generator-source',
    address: ':root',
    state: { [hovered]: '12px' },
  })
  const panelToken = createNewTokenGenerator({
    prefixName: 'panel',
    address: '.Panel',
  })
  const local = panelToken(source, { state: { [active]: '16px' } })
  const css = compileRules([[['.Consumer'], 'width', local]])
  expect(local.address).toBe('.Panel')
  expect(source.address).toBe(':root')
  expect(css).toMatch(
    new RegExp(
      `\\.Panel\\s*\\{[^}]*--${local.name}: if\\(style\\(--generator-active: 1\\): 16px; else: var\\(--generator-source\\)\\);`,
    ),
  )
  expect(css).toMatch(/:root\s*\{[^}]*--generator-source: if\(style\(--generator-source-hover: 1\): 12px; else: 8px\);/)
  expect(css.match(/style\(--generator-source-hover: 1\)/g)).toHaveLength(1)
})

test('保留泛型、特殊格式与 default 覆盖，调用配置不接受名称和地址', () => {
  const createToken = createNewTokenGenerator({
    prefixName: 'forms',
    address: '.Forms',
  })
  const number = createToken(2)
  const text = createToken('4px')
  const structured = createToken(
    { amount: 7 },
    { toCSSString: data => `${data.amount}px` },
  )
  const copied = createToken(text, { default: 9 })
  expectTypeOf(number.default).toEqualTypeOf<number>()
  expectTypeOf(text.default).toEqualTypeOf<string>()
  expectTypeOf(structured.default).toEqualTypeOf<{ amount: number }>()
  expectTypeOf(copied.default).toEqualTypeOf<9>()
  type Options = NonNullable<Parameters<typeof createToken>[1]>
  expectTypeOf<string>().not.toExtend<Options>()
  expectTypeOf<{
    name: string
    state: { hover: number }
  }>().not.toExtend<Options>()
  expectTypeOf<{
    address: string
    state: { hover: number }
  }>().not.toExtend<Options>()
  const css = compileRules([
    [['.Forms'], 'opacity', number],
    [['.Forms'], 'height', structured],
    [['.Forms'], 'order', copied],
  ])
  expect(css).toContain(`--${number.name}: 2;`)
  expect(css).toContain(`--${structured.name}: 7px;`)
  expect(css).toContain(`--${copied.name}: 9;`)
})

test('未配置地址时随消费位置发布，不继承来源的固定地址', () => {
  const createToken = createNewTokenGenerator({ prefixName: 'local' })
  const source = token('8px', { name: 'local-source', address: ':root' })
  const local = createToken(source)
  const css = compileRules([[['.Local'], 'width', local]])
  expect(local.address).toBeUndefined()
  expect(css).toMatch(
    new RegExp(`\\.Local\\s*\\{[^}]*--${local.name}: var\\(--local-source\\);`),
  )
})

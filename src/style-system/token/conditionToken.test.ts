/** 核对原生条件按实际消费位置发布，及实例声明与普通属性的边界。 */
import { expect, test } from 'vitest'
import { atom } from '../atom'
import { compileCSS, compileRules } from '../css-root'
import { media } from '../condition'
import { isHovered } from '../pieces/conditions/interaction'
import { multiply } from '../pieces/functions/calc'
import { rules } from '../rule'
import { conditionToken, declareTokenStyles, token } from './index'
import { createStyleValueScope } from './style-value-scope'

test('同址重复引用共用输出，嵌套地址各自补全，最后一个消费者退出后撤销', () => {
  const over = conditionToken(isHovered, 'sample-over')
  const width = token('4px', { state: { 'sample-over': '6px' } })
  expect(compileCSS()).not.toContain('--sample-over')
  const first = rules('.First', {
    opacity: over,
    height: over('2px', '4px'),
    width,
    top: multiply(over, '2px'),
    left: atom('3px', { 'sample-over': '5px' }),
  })
  const second = rules(['@layer demo', media('(width > 0px)'), '.Second', '& > span'], { opacity: over })
  try {
    const css = compileCSS()
    expect(css.match(/--sample-over: 0;/g)).toHaveLength(2)
    expect(css.match(/--sample-over: 1;/g)).toHaveLength(2)
    expect(css).toContain('@layer demo {\n@media (width > 0px) {\n.Second {\n& > span {')
    expect(css).toContain('top: calc(var(--sample-over) * 2px);')
    expect(css).toContain('left: if(style(--sample-over: 1): 5px; else: 3px);')
    expect(css).not.toMatch(/<scan-target-path>|:hover:hover/)
    expect(compileCSS()).toBe(css)
    first.remove()
    expect(compileCSS()).not.toContain('.First')
    expect(compileCSS()).toContain('--sample-over: 1;')
    second.remove()
    expect(compileCSS()).not.toContain('--sample-over')
  } finally {
    first.remove()
    second.remove()
  }
})

test('缺省和显式重选按使用处发布，派生定义默认保留固定地址', () => {
  const root = token('4px', { name: 'root-size', address: ':root' })
  const fixed = token(root, { name: 'fixed-size', address: '.Parent' })
  const inherited = token(fixed, { name: 'inherited-size' })
  const local = token(fixed, { name: 'local-size', address: '<scan-target-path>' })
  const implicit = token('3px', 'implicit-size')
  const css = compileRules([
    [['.Child'], 'width', inherited],
    [['.Child'], 'height', local],
    [['.Child'], 'top', implicit],
    [['.Other'], 'height', local],
    [['.Other'], 'top', implicit],
  ])
  expect(css).toMatch(/:root \{[^}]*--root-size: 4px;/)
  expect(css).toMatch(/\.Parent \{[^}]*--inherited-size: var\(--fixed-size\);/)
  expect(css.match(/--local-size: var\(--fixed-size\);/g)).toHaveLength(2)
  expect(css.match(/--implicit-size: 3px;/g)).toHaveLength(2)
  expect(css).not.toContain('<scan-target-path>')
  expect(local.address).toBe('<scan-target-path>')
})

test('没有具体位置的实例材料不能把扫描地址输出为选择器或退回根', () => {
  const over = conditionToken(isHovered, 'inline-over')
  const scope = createStyleValueScope()
  expect(() => scope.resolve(new Map([[over, over(1, 0)]]))).toThrow('扫描目标')
})

test('同一原生条件在固定定义处计算，派生回调不重复发布来源', () => {
  const over = conditionToken(isHovered, 'fixed-over')
  const fixed = token(over, { name: 'fixed-over-value', address: '.Parent' })
  const css = compileRules([[['.Child'], 'opacity', fixed]])
  expect(css.match(/--fixed-over: 1;/g)).toHaveLength(1)
  expect(css).toMatch(/\.Parent \{[^}]*&:hover \{\s*--fixed-over: 1;/)
  expect(css).not.toMatch(/\.Child \{[^}]*--fixed-over:/)
})

test('实例声明按名称写入，普通属性中的同名字符串保留 CSS 含义', () => {
  expect(declareTokenStyles({ size: 0 })).toEqual({ '--size': 0 })
  const handle = rules('.Sample', { appearance: 'none', size: '12px' })
  try {
    expect(compileCSS()).toContain('appearance: none;')
    expect(compileCSS()).toContain('size: 12px;')
    expect(compileCSS()).not.toContain('--size:')
  } finally {
    handle.remove()
  }
})

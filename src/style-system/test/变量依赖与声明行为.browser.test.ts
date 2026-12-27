/** 根据地状态使用该处基础；通过浏览器验证显式赋值与层叠。 */
import { token } from '../token'
import type { JSSValuable } from '../content'

import { afterEach, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { compileRules } from '../css-root'
import { declare } from '../operations/declare'
import { add, multiply } from '../pieces/functions/calc'

import { key } from '../key-definition'
import { condition } from '../condition'

afterEach(() => document.body.replaceChildren())

/**
 * 将本例的一次编译 CSS 与明确选择器元素挂到浏览器，断言仍由各场景直接表达。
 */
function mountCSS(css: string, className: string, tag = 'div'): HTMLElement {
  document.body.appendChild(document.createElement('style')).textContent = css
  const element = document.body.appendChild(document.createElement(tag))
  element.className = className
  return element
}

test('普通 Key 两次声明保留 join，状态不移到局部', () => {
  const phase = token(0, { address: ':root' })
  const source = token('10px', {
    name: 'joined-key-state',
    state: { [phase]: base => multiply(base, 2) },
  })
  const target = key('--joined-key-state', {
    join: values =>
      values.reduce<JSSValuable>((total, item) => add(total, item), '0px'),
  })
  const css = compileRules([
    [['.Parent[data-phase]'], phase, 1],
    [['.Parent'], 'width', source],
    [['.Child'], ...declare(target, '3px')],
    [['.Child'], ...declare(target, '4px')],
    [['.Child'], 'width', 'var(--joined-key-state)'],
  ])
  const element = mountCSS(css, 'Child')
  expect(getComputedStyle(element).width).toBe('7px')
  element.dataset.phase = ''
  expect(getComputedStyle(element).width).toBe('7px')
})

test.each(['Token', 'Key'])(
  '同一变量通过%s declare 后覆盖当地取值，保持7px',
  entry => {
    const phase = token(0, { address: ':root' })
    const source = token('10px', {
      name: `shared-state-size-${entry}`,
      state: { [phase]: base => multiply(base, 2) },
    })
    const local = entry === 'Key' ? key(`--${source.name}`) : source
    const css = compileRules([
      [['[data-phase]'], phase, 1],
      [['.Parent'], 'width', source],
      [['.Child'], ...declare(local, '7px')],
      [['.Child'], 'width', `var(--${source.name})`],
    ])
    const element = mountCSS(css, 'Child')
    expect(getComputedStyle(element).width).toBe('7px')
    element.dataset.phase = ''
    expect(getComputedStyle(element).width).toBe('7px')
    delete element.dataset.phase
    expect(getComputedStyle(element).width).toBe('7px')
  },
)

test('显式声明覆盖变量结果，环境变化后仍使用显式7px', () => {
  const phase = token(0, { address: ':root' })
  const size = token('10px', {
    name: 'base-local-size',
    address: '.Local',
    state: { [phase]: base => multiply(base, 2) },
  })
  const css = compileRules([
    [['.Local'], ...declare(size, '7px')],
    [['.Local[data-phase]'], phase, 1],
    [['.Local'], 'width', 'var(--base-local-size)'],
  ])
  const element = mountCSS(css, 'Local')
  expect(getComputedStyle(element).width).toBe('7px')
  element.dataset.phase = ''
  expect(getComputedStyle(element).width).toBe('7px')
  delete element.dataset.phase
  expect(getComputedStyle(element).width).toBe('7px')
  expect(css).not.toContain('--base-local-size: var(--base-local-size);')
})

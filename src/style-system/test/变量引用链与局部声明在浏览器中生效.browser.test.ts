/** 在浏览器验证黑盒引用链、成员状态和局部声明。 */
import { stateCondition } from '../state-condition'
import { conditionToken, token, cssTokenName } from '../token'
import { afterEach, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { condition } from '../condition'
import { compileRules } from '../css-root'

import { createJSSContent } from '../content'
import { focusOutline } from '../pieces/tokens/focus'
import { baseBorderWidth } from '../pieces/tokens/boundary'
import { focusVisible } from '../pieces/tokens/context'
import type { Rules } from '../rule'

const isChainHovered = conditionToken(stateCondition('&:where([data-hover])'), 'chainHovered')
const isChainActive = conditionToken(stateCondition('&:where([data-active])'), 'chainActive')

const isSpecific = conditionToken(stateCondition('&[data-specific]'), 'chainSpecific')
const isLater = conditionToken(stateCondition('&:where([data-later])'), 'chainLater')

afterEach(() => document.body.replaceChildren())

test('焦点轮廓读取调用者选择的具体颜色，局部声明保持独立', async () => {
  const accent = token('black', {
    name: 'focus-accent',
    address: '.AccentFocus',
  })
  const tone = token('gray', { name: 'focus-tone', address: '.ToneFocus' })
  const accentOutline = focusOutline(accent)
  const toneOutline = focusOutline(tone)
  const css = compileRules([
    [[condition('.AccentFocus')], 'outline', accentOutline],
    [[condition('.AccentFocus')], accent, 'rgb(12, 34, 56)'],
    [[condition('.ToneFocus')], 'outline', toneOutline],
    [[condition('.ToneFocus')], tone, 'rgb(56, 78, 90)'],
  ])
  expect(css).toContain(
    `${cssTokenName(accentOutline)}: if(style(${cssTokenName(focusVisible)}: 1): calc(${baseBorderWidth.toCSSString()} * 2) solid ${accent.toCSSString()}; else: none);`,
  )
  document.body.appendChild(document.createElement('style')).textContent = css
  const accentButton = document.body.appendChild(
    document.createElement('button'),
  )
  accentButton.className = 'AccentFocus'
  const toneButton = document.body.appendChild(document.createElement('button'))
  toneButton.className = 'ToneFocus'
  expect(getComputedStyle(accentButton).outlineStyle).toBe('none')
  await userEvent.tab()
  expect(accentButton.matches(':focus-visible')).toBe(true)
  expect(getComputedStyle(accentButton).outlineColor).toBe('rgb(12, 34, 56)')
  accentButton.style.setProperty(cssTokenName(baseBorderWidth), '3px')
  expect(getComputedStyle(accentButton).outlineWidth).toBe('6px')
  await userEvent.tab()
  expect(toneButton.matches(':focus-visible')).toBe(true)
  expect(getComputedStyle(toneButton).outlineColor).toBe('rgb(56, 78, 90)')
  expect(getComputedStyle(accentButton).outlineStyle).toBe('none')
})

test('焦点提示保留 CSS 特异性，鼠标 focus 不等于 focusVisible', async () => {
  const width = token('10px', {
    name: 'focused-size',
    address: '.Focused',
    state: { focus: '12px', hover: '20px', active: '30px' },
  })
  const style = document.body.appendChild(document.createElement('style'))
  style.textContent = compileRules([[[condition('.Focused')], 'width', width]])
  const element = document.body.appendChild(document.createElement('button'))
  element.className = 'Focused'
  element.style.padding = '0'
  element.style.border = '0'
  element.textContent = '焦点状态'
  await userEvent.click(element)
  await userEvent.unhover(element)
  expect(element.matches(':focus')).toBe(true)
  expect(element.matches(':focus-visible')).toBe(false)
  expect(getComputedStyle(element).width).toBe('10px')
  await userEvent.keyboard('[ArrowRight]')
  expect(element.matches(':focus-visible')).toBe(true)
  expect(getComputedStyle(element).width).toBe('12px')
  await userEvent.hover(element)
  expect(getComputedStyle(element).width).toBe('20px')
  await userEvent.keyboard('[Space>]')
  try {
    expect(element.matches(':focus-visible:hover:active')).toBe(true)
    expect(getComputedStyle(element).width).toBe('30px')
    await userEvent.unhover(element)
    expect(getComputedStyle(element).width).toBe('30px')
  } finally {
    await userEvent.keyboard('[/Space]')
  }
  expect(getComputedStyle(element).width).toBe('12px')
})

test.each([false, true])(
  '首次状态内引用与普通消费的顺序不改变浏览器结果：%s',
  ordinaryFirst => {
    const inner = token('10px', {
      address: '.Audit',
      state: { [isChainHovered]: '20px' },
    })
    const outer = token('1px', {
      address: '.Audit',
      state: { [isChainHovered]: inner },
    })
    const rules: Rules = [
      [[condition('.Audit')], 'margin-left', outer],
      [[condition('.Audit')], 'width', inner],
    ]
    const style = document.body.appendChild(document.createElement('style'))
    style.textContent = compileRules(ordinaryFirst ? rules.reverse() : rules)
    const element = document.body.appendChild(document.createElement('div'))
    element.className = 'Audit'
    expect(getComputedStyle(element).width).toBe('10px')
    expect(getComputedStyle(element).marginLeft).toBe('1px')
    element.dataset.hover = ''
    expect(getComputedStyle(element).width).toBe('20px')
    expect(getComputedStyle(element).marginLeft).toBe('20px')
    delete element.dataset.hover
    expect(getComputedStyle(element).width).toBe('10px')
    expect(getComputedStyle(element).marginLeft).toBe('1px')
  },
)

test('两个条件独立匹配，优先分支后写', () => {
  const size = token('10px', {
    name: 'priority-size',
    address: '.Priority',
    state: { [isLater]: '30px', [isSpecific]: '20px' },
  })
  const style = document.body.appendChild(document.createElement('style'))
  style.textContent = compileRules([[[condition('.Priority')], 'width', size]])
  const element = document.body.appendChild(document.createElement('div'))
  element.className = 'Priority'
  element.dataset.specific = ''
  element.dataset.later = ''
  expect(getComputedStyle(element).width).toBe('20px')
  delete element.dataset.specific
  expect(getComputedStyle(element).width).toBe('30px')
  delete element.dataset.later
  expect(getComputedStyle(element).width).toBe('10px')
})

test('状态内容组合各来源当前 CSS 状态值', () => {
  const palette = token('gray', {
    name: 'context-palette-color',
    address: '.StateContext, .IndependentPalette',
    state: { [isChainHovered]: 'blue', [isChainActive]: 'red' },
  })
  const surface = token('white', {
    name: 'context-surface-color',
    address: '.StateContext',
    state: { [isChainHovered]: palette },
  })
  const first = token('10px', {
    name: 'context-first-size',
    address: '.StateContext',
    state: { [isChainHovered]: '20px', [isChainActive]: '30px' },
  })
  const second = token('1px', {
    name: 'context-second-size',
    address: '.StateContext',
    state: { [isChainHovered]: '3px', [isChainActive]: '5px' },
  })
  const missing = token('7px', {
    name: 'context-missing-size',
    address: '.StateContext',
    state: { [isChainActive]: '9px' },
  })
  const combined = token('1px', {
    name: 'context-combined-size',
    address: '.StateContext',
    state: { [isChainHovered]: createJSSContent(
          resolve =>
            `calc(${resolve(first)} + ${resolve(second)} + ${resolve(missing)})`,
          [first, second, missing],
        ) },
  })
  document.body.appendChild(document.createElement('style')).textContent =
    compileRules([
      [[condition('.StateContext')], 'background-color', surface],
      [[condition('.StateContext')], 'width', combined],
      [[condition('.IndependentPalette')], 'color', palette],
    ])
  const element = document.body.appendChild(document.createElement('div'))
  element.className = 'StateContext'
  const independent = document.body.appendChild(document.createElement('div'))
  independent.className = 'IndependentPalette'
  expect(getComputedStyle(element).backgroundColor).toBe('rgb(255, 255, 255)')
  expect(getComputedStyle(element).width).toBe('1px')
  element.dataset.hover = ''
  expect(getComputedStyle(element).backgroundColor).toBe('rgb(0, 0, 255)')
  expect(getComputedStyle(element).width).toBe('30px')
  element.dataset.active = ''
  independent.dataset.active = ''
  expect(getComputedStyle(element).backgroundColor).toBe('rgb(255, 0, 0)')
  expect(getComputedStyle(element).width).toBe('44px')
  expect(getComputedStyle(independent).color).toBe('rgb(255, 0, 0)')
  delete element.dataset.hover
  expect(getComputedStyle(element).backgroundColor).toBe('rgb(255, 255, 255)')
  expect(getComputedStyle(element).width).toBe('1px')
})

test('普通 hover 条件中的状态配方引用来源当前状态', () => {
  const palette = token('gray', {
    name: 'explicit-palette-color',
    address: '.ExplicitContext',
    state: { [isChainHovered]: 'blue', [isChainActive]: 'red' },
  })
  const surface = token('white', {
    name: 'explicit-surface-color',
    address: '.ExplicitContext',
    state: { [isChainHovered]: palette },
  })
  document.body.appendChild(document.createElement('style')).textContent =
    compileRules([
      [
        [condition('.ExplicitContext'), condition('&:where([data-hover])')],
        'background-color',
        surface,
      ],
    ])
  const element = document.body.appendChild(document.createElement('div'))
  element.className = 'ExplicitContext'
  element.dataset.hover = ''
  expect(getComputedStyle(element).backgroundColor).toBe('rgb(0, 0, 255)')
  element.dataset.active = ''
  expect(getComputedStyle(element).backgroundColor).toBe('rgb(255, 0, 0)')
})

test('普通 active 条件内的 hover 配方读取来源 active 值', () => {
  const palette = token('gray', {
    name: 'nested-palette-color',
    address: '.NestedContext',
    state: { [isChainHovered]: 'blue', [isChainActive]: 'red' },
  })
  const surface = token('white', {
    name: 'nested-surface-color',
    address: '.NestedContext',
    state: { [isChainHovered]: palette },
  })
  document.body.appendChild(document.createElement('style')).textContent =
    compileRules([
      [
        [condition('.NestedContext'), condition('&:where([data-active])')],
        'background-color',
        surface,
      ],
    ])
  const element = document.body.appendChild(document.createElement('div'))
  element.className = 'NestedContext'
  element.dataset.active = ''
  expect(getComputedStyle(element).backgroundColor).toBe('rgb(255, 255, 255)')
  element.dataset.hover = ''
  expect(getComputedStyle(element).backgroundColor).toBe('rgb(255, 0, 0)')
})

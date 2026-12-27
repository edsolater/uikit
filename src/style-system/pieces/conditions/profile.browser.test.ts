/** 验证共享分类条件跨主体复用，以及局部条件和交互标记的实际 CSS 效果。 */
import { afterEach, expect, test } from 'vitest'
import { stateCondition } from '../../state-condition'
import { compileCSS } from '../../css-root'
import { rules, type RulesHandle } from '../../rule'
import { contextSize, contextEmphasis } from '../tokens/context'
import { multiply } from '../functions/calc'
import { conditionToken, cssTokenName, token } from '../../token'
import { baseRadius } from '../tokens/radius'
import { baseOpacity } from '../tokens/opacity'
import {
  isFilled,
  isOutlined,
  isPlain,
  isToned,
  isDanger,
  isSoft,
  isStrong,
  isSmall,
  isLarge,
  isXlarge,
} from './profile'
import { isLoading, isEnabled } from './interaction'

const handles: RulesHandle[] = []

test('材料复用尺寸与强调条件后保留实际倍率，并在退出状态时恢复基础', () => {
  const address = '.ProfileMaterials'
  handles.push(
    rules(address, {
      'border-radius': multiply(baseRadius, contextSize({ small: 0.5, large: 2, xlarge: 3 }, 1)),
      'opacity': token(baseOpacity, { address, state: { disabled: 0.48, soft: 0.72 } }),
    }),
  )
  document.body.appendChild(document.createElement('style')).textContent =
    compileCSS()
  const button = document.body.appendChild(document.createElement('button'))
  button.className = 'ProfileMaterials'
  expect(getComputedStyle(button).borderTopLeftRadius).toBe('4px')
  expect(getComputedStyle(button).opacity).toBe('1')
  for (const [size, radius] of [
    ['small', '2px'],
    ['large', '8px'],
    ['xlarge', '12px'],
  ]) {
    button.style.setProperty(cssTokenName(contextSize), size)
    expect(getComputedStyle(button).borderTopLeftRadius).toBe(radius)
  }
  button.style.setProperty(cssTokenName(contextEmphasis), 'soft')
  expect(getComputedStyle(button).opacity).toBe('0.72')
  button.style.removeProperty(cssTokenName(contextEmphasis))
  button.disabled = true
  expect(getComputedStyle(button).opacity).toBe('0.48')
  button.style.removeProperty(cssTokenName(contextSize))
  button.disabled = false
  expect(getComputedStyle(button).borderTopLeftRadius).toBe('4px')
  expect(getComputedStyle(button).opacity).toBe('1')
})

afterEach(() => {
  for (const handle of handles.splice(0)) handle.remove()
  document.body.replaceChildren()
})

test.each([
  ['填充', isFilled, 'data-appearance', 'filled', 'filled-extra'],
  ['轮廓', isOutlined, 'data-appearance', 'outlined', 'filled'],
  ['轻量', isPlain, 'data-appearance', 'plain', 'outlined'],
  ['有语气', isToned, 'data-tone', 'info', undefined],
  ['危险', isDanger, 'data-tone', 'danger', 'dangerous'],
  ['柔和', isSoft, 'data-emphasis', 'soft', 'strong'],
  ['强调', isStrong, 'data-emphasis', 'strong', 'soft'],
  ['小尺寸', isSmall, 'data-size', 'small', 'large'],
  ['大尺寸', isLarge, 'data-size', 'large', 'xlarge'],
  ['超大尺寸', isXlarge, 'data-size', 'xlarge', 'large'],
] as const)(
  '%s 条件在不同主体中同时支持 state 和规则地址',
  (_, profile, attribute, matching, other) => {
    const matches = conditionToken(profile, `profile-${matching}`)
    const distance = token('10px', {
      address: '.ProfileSubject',
      state: { [matches]: '12px' },
    })
    handles.push(
      rules('.ProfileSubject', {
        'padding-left': distance,
        'padding-right': '4px',
      }),
      rules(['.ProfileSubject', profile], { 'padding-right': '8px' }),
    )
    const style = document.body.appendChild(document.createElement('style'))
    style.textContent = compileCSS()
    const action = document.body.appendChild(document.createElement('button'))
    const panel = document.body.appendChild(document.createElement('div'))
    action.className = 'ProfileSubject ProfileAction'
    panel.className = 'ProfileSubject ProfilePanel'
    for (const element of [action, panel]) {
      expect(getComputedStyle(element).paddingLeft).toBe('10px')
      expect(getComputedStyle(element).paddingRight).toBe('4px')
      element.setAttribute(attribute, matching)
      expect(getComputedStyle(element).paddingLeft).toBe('12px')
      expect(getComputedStyle(element).paddingRight).toBe('8px')
      if (other === undefined) element.removeAttribute(attribute)
      else element.setAttribute(attribute, other)
      expect(getComputedStyle(element).paddingLeft).toBe('10px')
      expect(getComputedStyle(element).paddingRight).toBe('4px')
    }
  },
)

test('loading 只匹配状态集合成员，enabled 同时排除原生和标记禁用', () => {
  handles.push(
    rules('.ProfileStatus', { 'padding-left': '4px', 'padding-right': '4px' }),
    rules(['.ProfileStatus', isLoading], { 'padding-left': '12px' }),
    rules(['.ProfileStatus', isEnabled], { 'padding-right': '8px' }),
  )
  const style = document.body.appendChild(document.createElement('style'))
  style.textContent = compileCSS()
  const action = document.body.appendChild(document.createElement('button'))
  const panel = document.body.appendChild(document.createElement('div'))
  for (const element of [action, panel]) {
    element.className = 'ProfileStatus'
    for (const [status, expected] of [
      ['', '4px'],
      ['loading', '12px'],
      ['busy loading', '12px'],
      ['preloading loading-extra', '4px'],
    ]) {
      element.dataset.status = status
      expect(getComputedStyle(element).paddingLeft).toBe(expected)
      expect(getComputedStyle(element).paddingRight).toBe('8px')
    }
    element.dataset.status = 'busy disabled'
    expect(getComputedStyle(element).paddingRight).toBe('4px')
    element.dataset.status = 'not-disabled'
    expect(getComputedStyle(element).paddingRight).toBe('8px')
  }
  action.disabled = true
  expect(getComputedStyle(action).paddingRight).toBe('4px')
  expect(getComputedStyle(panel).paddingRight).toBe('8px')
  action.disabled = false
  expect(getComputedStyle(action).paddingRight).toBe('8px')
})

test('局部条件各自提供环境，独立条件不改写共享分类的含义', () => {
  const isOpen = conditionToken(stateCondition('&[data-local="open"]'), 'probeOpen')
  const isClosed = conditionToken(stateCondition('&[data-local="closed"]'), 'probeClosed')
  const distance = token('10px', {
    address: '.LocalProfile',
    state: { [isOpen]: '12px', [isClosed]: '14px' },
  })
  handles.push(
    rules('.LocalProfile', {
      'padding-left': distance,
      'padding-right': '4px',
    }),
    rules(['.LocalProfile', isFilled], { 'padding-right': '8px' }),
  )
  const style = document.body.appendChild(document.createElement('style'))
  style.textContent = compileCSS()
  const first = document.body.appendChild(document.createElement('button'))
  const second = document.body.appendChild(document.createElement('div'))
  first.className = second.className = 'LocalProfile'
  first.dataset.local = 'open'
  second.dataset.local = 'closed'
  expect(getComputedStyle(first).paddingLeft).toBe('12px')
  expect(getComputedStyle(second).paddingLeft).toBe('14px')
  first.dataset.appearance = 'filled'
  expect(getComputedStyle(first).paddingRight).toBe('8px')
  expect(getComputedStyle(second).paddingRight).toBe('4px')
  first.dataset.local = 'closed'
  expect(getComputedStyle(first).paddingLeft).toBe('14px')
  expect(getComputedStyle(first).paddingRight).toBe('8px')
  expect(getComputedStyle(second).paddingLeft).toBe('14px')
  delete second.dataset.local
  expect(getComputedStyle(second).paddingLeft).toBe('10px')
  expect(getComputedStyle(first).paddingLeft).toBe('14px')
})

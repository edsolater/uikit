/** 在真实交互中区分当前目标、祖先定义和区域焦点。 */
import { expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { atom } from '../atom'
import { compileRules } from '../css-root'
import { hover, active, focused, focusWithin, focusVisible } from '../pieces/tokens/context'
import { token } from './index'

test('局部原生状态跟随消费元素，固定地址上的公式沿用祖先结果', async () => {
  const shadow = token('2px', { address: '.Area', state: { hover: '6px' } })
  const style = document.head.appendChild(document.createElement('style'))
  style.textContent = compileRules([
    [['.Area'], 'padding', '24px'],
    [['.Area'], 'margin-left', shadow],
    [['.Area'], 'opacity', hover(0.8, 1)],
    [['.Area'], 'z-index', focused],
    [['.Area'], 'flex-grow', focusWithin],
    [['.Area'], 'flex-shrink', focusVisible],
    [['.Area'], 'order', active],
    [['.Inner'], 'margin-left', shadow],
    [['.Inner'], 'opacity', atom(1, { hover: 0.8 })],
    [['.Inner'], 'order', active],
    [['.Inner'], 'flex-grow', focusWithin],
    [['.Inner'], 'flex-shrink', atom(0, { focus: 1 })],
  ])
  const area = document.body.appendChild(document.createElement('div'))
  area.className = 'Area'
  area.tabIndex = 0
  const inner = area.appendChild(document.createElement('button'))
  inner.className = 'Inner'
  inner.textContent = '确认'
  const other = document.body.appendChild(document.createElement('button'))
  other.className = 'Inner'
  other.textContent = '取消'
  const read = (element: HTMLElement) => {
    const css = getComputedStyle(element)
    return [css.opacity, css.marginLeft, css.order, css.flexGrow, css.flexShrink]
  }
  try {
    await userEvent.hover(area)
    expect(area.matches(':hover')).toBe(true)
    expect(inner.matches(':hover')).toBe(false)
    expect(read(inner)).toEqual(['1', '6px', '0', '0', '0'])
    expect(read(other)).toEqual(['1', '0px', '0', '0', '0'])
    await userEvent.click(inner)
    expect(inner.matches(':focus')).toBe(true)
    expect(area.matches(':focus')).toBe(false)
    expect(area.matches(':focus-within')).toBe(true)
    expect(inner.matches(':focus-visible')).toBe(false)
    expect(read(inner)).toEqual(['0.8', '6px', '0', '1', '0'])
    expect(getComputedStyle(area).getPropertyValue('--focused')).toBe('0')
    expect(getComputedStyle(area).flexGrow).toBe('1')
    await userEvent.keyboard('[Space>]')
    try {
      expect(inner.matches(':active:focus-visible')).toBe(true)
      expect(read(inner)).toEqual(['0.8', '6px', '1', '1', '1'])
    } finally {
      await userEvent.keyboard('[/Space]')
    }
    expect(getComputedStyle(inner).order).toBe('0')
    await userEvent.unhover(inner)
    await userEvent.tab()
    expect(other.matches(':focus-visible')).toBe(true)
    expect(read(inner)).toEqual(['1', '2px', '0', '0', '0'])
    expect(read(other)).toEqual(['1', '0px', '0', '1', '1'])
    await userEvent.tab({ shift: true })
    await userEvent.tab({ shift: true })
    expect(area.matches(':focus-visible')).toBe(true)
    expect(getComputedStyle(area).getPropertyValue('--focused')).toBe('1')
    expect(getComputedStyle(area).flexShrink).toBe('1')
  } finally {
    style.remove()
    area.remove()
    other.remove()
  }
})

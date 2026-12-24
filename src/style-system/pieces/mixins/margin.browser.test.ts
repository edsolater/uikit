import { expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { atom } from '../../atom'
import { compileCSS } from '../../css-root'
import { rules } from '../../rule'
import { cssTokenName } from '../../token/css'
import { isStrong } from '../conditions/profile'
import { baseMargin } from '../tokens/space'
import { margin } from './margin'

test('省略状态和脱流条件同时约束默认边距与状态边距', () => {
  const handle = rules('.MarginSample', [
    margin(atom(0.5, { [isStrong]: 2, '&[data-level="2"]': '3px 5px', plain: 'omit' })),
  ])
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    style.textContent = `:where(.MarginSample) { margin-block: 7px; } ${compileCSS()}`
    item.className = 'MarginSample'
    item.style.setProperty(cssTokenName(baseMargin), '20px')
    const css = getComputedStyle(item)
    expect(css.marginBlock).toBe('10px')
    item.dataset.emphasis = 'strong'
    expect(css.marginBlock).toBe('40px')
    item.dataset.level = '2'
    expect(css.marginBlock).toBe('3px 5px')
    item.dataset.appearance = 'plain'
    expect(css.marginBlock).toBe('7px')
    delete item.dataset.appearance
    item.dataset.plugin = 'fixed'
    expect(css.marginBlock).toBe('7px')
    delete item.dataset.plugin
    expect(css.marginBlock).toBe('3px 5px')
  } finally {
    handle.remove()
    item.remove()
    style.remove()
  }
})

test.each([
  ['倍率回调', (base: unknown) => Number(base) * 2, '20px'],
  ['具体长度', '2rem', '32px'],
] as const)('%s 在悬停和轻量外观交集让位后恢复，默认倍率每轮只读一次', async (_, hover, expected) => {
  let reads = 0
  const handle = rules('.MarginSample', [
    margin(atom(() => {
      reads++
      return 0.5
    }, { hover, plain: 'omit' })),
  ])
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    expect(reads).toBe(0)
    item.className = 'MarginSample'
    item.style.height = '24px'
    item.style.setProperty(cssTokenName(baseMargin), '20px')
    const css = getComputedStyle(item)
    for (const round of [1, 2]) {
      style.textContent = `:where(.MarginSample) { margin-block: 7px; } ${compileCSS()}`
      expect(reads).toBe(round)
      expect(css.marginBlock).toBe('10px')
      await userEvent.hover(item)
      expect(css.marginBlock).toBe(expected)
      item.dataset.appearance = 'plain'
      expect(css.marginBlock).toBe('7px')
      delete item.dataset.appearance
      expect(css.marginBlock).toBe(expected)
      await userEvent.unhover(item)
    }
  } finally {
    handle.remove()
    item.remove()
    style.remove()
  }
})

import { expect, test } from 'vitest'
import { compileCSS } from '../../css-root'
import { omit, rules } from '../../rule'
import { cssTokenName } from '../../token/css'
import { baseMargin } from '../tokens/space'
import { margin } from './margin'

test('省略状态和脱流条件同时约束默认边距与状态边距', () => {
  const handle = rules('.MarginSample', [
    margin(0.5, { state: { strong: 2, '&[data-level="2"]': '3px 5px', plain: omit } }),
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

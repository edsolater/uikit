import { expect, test } from 'vitest'
import { atom } from './atom'
import { compileRules } from './css-root'
import { multiply } from './pieces/functions/calc'

test('计算中的 Atom 共用相同状态，独立状态可同时生效，正向条件与省略 约束整条声明', () => {
  const size = atom('omit', { '&.ready': atom('10px', { '&.large': '20px', '&.skip': 'omit' }) })
  const scale = atom(2, { '&.large': 3, '&.double': 4 })
  const common = atom(2, { '&.large': 3 })
  const first = atom('10px', { '&.large': '20px', '&.double': '30px' })
  const last = atom('10px', { '&.double': '30px', '&.large': '20px' })
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    style.textContent = ':where(.Sample) { width: 7px; }' + compileRules([
      [['.Sample'], 'width', multiply(size, scale)],
      [['.Sample'], 'height', multiply(first, common)],
      [['.Sample'], 'min-height', multiply(last, common)],
    ])
    const css = getComputedStyle(item)
    for (const [classes, width] of [
      ['large double', '7px'],
      ['ready', '20px'],
      ['ready large', '60px'],
      ['ready double', '40px'],
      ['ready large double', '80px'],
      ['ready large double skip', '7px'],
    ]) {
      item.className = 'Sample ' + classes
      expect(css.width, classes).toBe(width)
    }
    expect(css.height).toBe('90px')
    expect(css.minHeight).toBe('60px')
  } finally {
    item.remove()
    style.remove()
  }
})

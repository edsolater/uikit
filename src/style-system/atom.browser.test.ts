import { onTestFinished, expect, test } from 'vitest'
import { atom } from './atom'
import { compileRules } from './css-root'
import { add, multiply } from './pieces/functions/calc'
import { token, createTokenStyleReader } from './token'
import { modify } from './operations/modify'

test('同一连续值驱动乘法和分段选择，映射首项与外层末项分别优先', () => {
  const heat = token(0, { name: 'sample-heat', address: ':root', cases: { low: '<0.5', lower: '<0.3' } })
  const step = token('4px', { name: 'sample-step', state: { low: '2px', lower: '0px' } })
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    item.className = 'Heat'
    style.textContent = compileRules([
      [['.Heat'], 'width', multiply(heat, '100px')],
      [['.Heat'], 'height', heat({ '<0.5': '20px', '<0.3': '10px' }, '40px')],
      [['.Heat'], 'margin-left', atom('4px', { low: '2px', lower: 0 })],
      [['.Heat'], 'padding-left', step],
      [['.Heat'], ...modify(step, { type: 'expression', detail: value => add(value, '1px') })],
      [['.Heat'], 'top', heat({ '<=0.5': '1px' }, '2px')],
      [['.Heat'], 'right', heat({ '>0.5': '1px' }, '2px')],
      [['.Heat'], 'bottom', heat({ '>=0.5': '1px' }, '2px')],
    ])
    const css = getComputedStyle(item)
    for (const [value, width, height, margin, padded, top, right, bottom] of [
      [0, 0, 20, 0, 1, 1, 2, 2],
      [0.2, 20, 20, 0, 1, 1, 2, 2],
      [0.4, 40, 20, 2, 3, 1, 2, 2],
      [0.5, 50, 40, 4, 5, 1, 2, 1],
      [0.8, 80, 40, 4, 5, 2, 1, 1],
    ]) {
      item.style.setProperty('--sample-heat', String(value))
      expect([css.width, css.height, css.marginLeft, css.paddingLeft, css.top, css.right, css.bottom])
        .toEqual([width, height, margin, padded, top, right, bottom].map(number => `${number}px`))
    }
  } finally {
    item.remove()
    style.remove()
  }
})

test('同一环境在定义处与消费处分别求值，局部零值阻断继承，撤销后恢复', () => {
  const busy = token(0, { name: 'sample-busy', address: ':root' })
  const density = token('normal', { name: 'sample-density', address: ':root' })
  const width = atom('10px', { [busy]: '20px' })
  const scale = density({ normal: 1, large: 2 })
  const parentSize = token(width, { name: 'parent-size', address: '.Sample' })
  const style = document.head.appendChild(document.createElement('style'))
  const parent = document.body.appendChild(document.createElement('div'))
  try {
    style.textContent = compileRules([
      [['.Sample'], busy, 1],
      [['.Sample'], density, 'large'],
      [['.Sample > div'], 'width', multiply(width, scale)],
      [['.Sample > div'], 'height', parentSize],
      [['.Sample > div'], 'opacity', busy(0.5, 1)],
    ])
    parent.className = 'Sample'
    const item = parent.appendChild(document.createElement('div'))
    const sibling = parent.appendChild(document.createElement('div'))
    const css = getComputedStyle(item)
    expect(css.width).toBe('40px')
    expect(css.opacity).toBe('0.5')
    const override = (value: number | undefined) => {
      const fields = createTokenStyleReader(() => busy.set(value), onTestFinished)()
      const field = fields['--sample-busy']
      if (field === undefined) item.style.removeProperty('--sample-busy')
      else item.style.setProperty('--sample-busy', String(field))
    }
    override(0)
    expect(css.width).toBe('20px')
    expect(css.height).toBe('20px')
    expect(css.opacity).toBe('1')
    expect(getComputedStyle(sibling).width).toBe('40px')
    item.style.setProperty('--sample-density', 'normal')
    expect(css.width).toBe('10px')
    override(undefined)
    expect(css.width).toBe('20px')
    expect(css.opacity).toBe('0.5')
  } finally {
    parent.remove()
    style.remove()
  }
})

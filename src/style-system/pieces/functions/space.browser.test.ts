/** 验证实际参照尺寸、基础间距和外边距状态如何影响吸附结果。 */
import { cssTokenName } from '../../token'
import { expect, test } from 'vitest'
import {
  contextSize,
  sizedSpace,
  baseMargin,
  baseSpace,
  compileRules,
  createNewTokenGenerator,
  multiply,
  toNearestMargin,
  toNearestSpace,
} from '../../index'

test('容器缩窄后，百分比和容器单位按实际长度重新吸附', () => {
  const style = document.head.appendChild(document.createElement('style'))
  const container = document.body.appendChild(document.createElement('div'))
  const item = container.appendChild(document.createElement('div'))
  container.style.containerType = 'inline-size'
  container.style.width = '400px'
  item.className = 'space-probe'
  const css = getComputedStyle(item)
  try {
    style.textContent = compileRules([
      [['.space-probe'], 'margin-right', toNearestMargin('7%')],
      [['.space-probe'], 'margin-left', toNearestSpace('calc(10cqi - 3px)')],
    ])
    expect(css.marginRight).toBe('32px')
    expect(css.marginLeft).toBe('40px')

    container.style.width = '300px'
    expect(css.marginRight).toBe('20px')
    expect(css.marginLeft).toBe('24px')
  } finally {
    container.remove()
    style.remove()
  }
})

test('基础间距和外边距可独立覆盖，两条曲线的候选长度保持固定', () => {
  const style = document.head.appendChild(document.createElement('style'))
  const override = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  item.className = 'space-probe'
  const css = getComputedStyle(item)
  try {
    style.textContent = compileRules([
      [['.space-probe'], 'column-gap', baseSpace],
      [['.space-probe'], 'margin-left', baseMargin],
      [['.space-probe'], 'row-gap', toNearestSpace('11px')],
      [['.space-probe'], 'margin-right', toNearestMargin('11px')],
    ])
    expect([css.columnGap, css.marginLeft]).toEqual(['8px', '8px'])

    override.textContent = compileRules([[[':root'], baseSpace, '10px']])
    expect([css.columnGap, css.marginLeft]).toEqual(['10px', '8px'])
    expect([css.rowGap, css.marginRight]).toEqual(['12px', '12px'])

    override.textContent = compileRules([[[':root'], baseMargin, '14px']])
    expect([css.columnGap, css.marginLeft]).toEqual(['8px', '14px'])
    expect([css.rowGap, css.marginRight]).toEqual(['12px', '12px'])
  } finally {
    item.remove()
    override.remove()
    style.remove()
  }
})

test('尺寸状态先缩放再吸附，乘法读取同一位置的生效值', () => {
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  item.className = 'space-probe'
  const css = getComputedStyle(item)
  const probeToken = createNewTokenGenerator({ prefixName: 'space-probe', address: '.space-probe' })
  const gap = probeToken(sizedSpace)
  const margin = probeToken(contextSize({ small: toNearestMargin(multiply(baseMargin, 0.5)), large: toNearestMargin(multiply(baseMargin, 1.5)), xlarge: toNearestMargin(multiply(baseMargin, 2)) }, baseMargin))
  try {
    style.textContent = compileRules([
      [['.space-probe'], 'gap', gap],
      [['.space-probe'], 'margin-left', margin],
      [['.space-probe'], 'padding-top', multiply(gap, 2)],
      [['.space-probe'], 'margin-right', multiply(margin, 2)],
    ])
    expect([css.gap, css.marginLeft, css.paddingTop, css.marginRight]).toEqual(['8px', '8px', '16px', '16px'])
    for (const [size, length, double] of [
      ['small', '4px', '8px'],
      ['large', '12px', '24px'],
      ['xlarge', '16px', '32px'],
    ]) {
      item.style.setProperty(cssTokenName(contextSize), size)
      expect([css.gap, css.marginLeft]).toEqual([length, length])
      expect([css.paddingTop, css.marginRight]).toEqual([double, double])
    }
  } finally {
    item.remove()
    style.remove()
  }
})

test('吸附取最近值，中点向上取，超出范围停在首尾档', () => {
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  item.className = 'space-probe'
  const sizes = [2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64]
  const css = getComputedStyle(item)
  try {
    style.textContent = compileRules([
      [['.space-probe'], 'column-gap', toNearestSpace('var(--desired)')],
      [['.space-probe'], 'margin-left', toNearestMargin('var(--desired)')],
    ])
    for (let index = 1; index < sizes.length; index++) {
      const lower = sizes[index - 1]
      const upper = sizes[index]
      const midpoint = (lower + upper) / 2
      item.style.setProperty('--desired', `${midpoint - 0.25}px`)
      expect([css.columnGap, css.marginLeft]).toEqual([`${lower}px`, `${lower}px`])
      item.style.setProperty('--desired', `${midpoint}px`)
      expect([css.columnGap, css.marginLeft]).toEqual([`${upper}px`, `${upper}px`])
    }
    item.style.setProperty('--desired', '0px')
    expect([css.columnGap, css.marginLeft]).toEqual(['2px', '2px'])
    item.style.setProperty('--desired', '100px')
    expect([css.columnGap, css.marginLeft]).toEqual(['64px', '64px'])
  } finally {
    item.remove()
    style.remove()
  }
})

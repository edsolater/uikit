/** 验证吸附工厂也能处理角度和时间。 */
import { expect, test } from 'vitest'
import { compileRules, createNearest } from '../../../index'

test('不等距角度按实际距离吸附，中点取较大的角度', () => {
  const nearestAngle = createNearest({
    name: 'nearest-angle',
    curve: [0, 15, 45, 90],
    unit: 'deg',
  })
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  item.className = 'angle-probe'
  try {
    style.textContent = compileRules([
      [['.angle-probe'], 'rotate', nearestAngle('var(--angle)')],
    ])
    item.style.setProperty('--angle', '29deg')
    expect(getComputedStyle(item).rotate).toBe('15deg')
    item.style.setProperty('--angle', '30deg')
    expect(getComputedStyle(item).rotate).toBe('45deg')
  } finally {
    item.remove()
    style.remove()
  }
})

test('时间可以在固定的毫秒值之间吸附', () => {
  const nearestDuration = createNearest({
    name: 'nearest-duration',
    curve: [100, 200, 500],
    unit: 'ms',
  })
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  item.className = 'duration-probe'
  try {
    style.textContent = compileRules([
      [['.duration-probe'], 'animation-duration', nearestDuration('320ms')],
    ])
    expect(getComputedStyle(item).animationDuration).toBe('0.2s')
  } finally {
    item.remove()
    style.remove()
  }
})

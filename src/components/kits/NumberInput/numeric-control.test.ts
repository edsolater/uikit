/**
 * 数字控件原值与滑块边界的回归测试。
 *
 * 检查空值、超展示范围和双柄不穿越，保留迁移前的全部断言。
 *
 * 不依赖市场数据或后台命令。
 */
import { expect, test } from 'vitest'
import { createRoot, createState, flush, val } from '@/foundation'
import type { NumberInputMode } from './NumberInput.prop'
import { numberInputBounds, rxNumberInputBounds, rxNumberInputSliderBounds } from './numeric-control'
import { acceptsNumberText, numberInputPrecisionStep, numberInputStep, moveRangeHandle, normalizeNumberInput, sliderPosition, validRange } from './numeric-control'

test('来源范围计算保留普通算法，并让模式与上下限的变化贯穿两级范围', () => {
  const scope = createRoot(dispose => {
    const mode = createState<NumberInputMode | undefined>('natural')
    const maximum = createState(12)
    const requested = createState(10)
    const bounds = rxNumberInputBounds(mode, -5, maximum)
    return { mode, maximum, requested, bounds, sliderBounds: rxNumberInputSliderBounds(mode, bounds, 2, requested), dispose }
  })
  try {
    expect(numberInputBounds('natural', -5, 12)).toEqual({ minimum: 0, maximum: 12 })
    expect(val(scope.bounds)).toEqual({ minimum: 0, maximum: 12 })
    expect(val(scope.sliderBounds)).toEqual({ minimum: 2, maximum: 10 })
    scope.maximum.set(6)
    flush()
    expect(val(scope.bounds)).toEqual({ minimum: 0, maximum: 6 })
    expect(val(scope.sliderBounds)).toEqual({ minimum: 2, maximum: 6 })
    scope.requested.set(4)
    flush()
    expect(val(scope.sliderBounds)).toEqual({ minimum: 2, maximum: 4 })
    scope.mode.set('positive')
    flush()
    expect(val(scope.bounds)).toEqual({ minimum: 1, maximum: 6 })
  } finally {
    scope.dispose()
  }
})

test('输入与提交按step十分之一精度归一，消除浮点尾巴并保留空和非数字编辑态', () => {
  expect(normalizeNumberInput('1.234', 1)).toBe('1.2')
  expect(normalizeNumberInput('0.12356', 0.01)).toBe('0.124')
  expect(normalizeNumberInput(String(0.1 + 0.2), 0.01)).toBe('0.3')
  expect(normalizeNumberInput('27.500000000000004', 1)).toBe('27.5')
  expect(normalizeNumberInput('1.000', 0.01)).toBe('1')
  expect(normalizeNumberInput('-0.00001', 0.01)).toBe('0')
  expect(normalizeNumberInput('0.00000001234', 1e-7)).toBe('1e-8')
  expect(normalizeNumberInput('100.4', 10)).toBe('100')
  expect(normalizeNumberInput('', 0.01)).toBe('')
  expect(normalizeNumberInput('1e-', 0.01)).toBe('1e-')
})

test('滑块位置不回写空值或超展示域手输，0为真实数值', () => {
  expect(sliderPosition('', 0, 10)).toBe(0)
  expect(sliderPosition('', 0, 10, 10)).toBe(10)
  expect(sliderPosition('0', 0, 10, 10)).toBe(0)
  expect(sliderPosition('300', 0, 10)).toBe(10)
  expect(sliderPosition('1.4', 0, 10)).toBe(1.4)
})

test('范围拖动单端且不穿越，空和单边不被填为默认范围', () => {
  expect(moveRangeHandle({ lower: '', upper: '' }, 'lower', 12.3, 0.1)).toEqual({ lower: '12.3', upper: '' })
  expect(moveRangeHandle({ lower: '', upper: '20' }, 'lower', 30, 0.1)).toEqual({ lower: '20', upper: '20' })
  expect(moveRangeHandle({ lower: '12', upper: '' }, 'upper', 1, 0.1)).toEqual({ lower: '12', upper: '12' })
  expect(moveRangeHandle({ lower: '0', upper: '' }, 'upper', 0, 0.1)).toEqual({ lower: '0', upper: '0' })
  expect(moveRangeHandle({ lower: '', upper: '12.34' }, 'lower', 30, 0.1)).toEqual({ lower: '12.3', upper: '12.34' })
  expect(moveRangeHandle({ lower: '12.34', upper: '' }, 'upper', 1, 0.1)).toEqual({ lower: '12.34', upper: '12.4' })
  expect(validRange({ lower: '', upper: '' })).toBe(true)
  expect(validRange({ lower: '', upper: '0' })).toBe(true)
  expect(validRange({ lower: '12.1', upper: '' })).toBe(true)
  expect(validRange({ lower: '21', upper: '20' })).toBe(false)
  expect(validRange({ lower: '-1', upper: '' }, 0)).toBe(false)
  expect(validRange(moveRangeHandle({ lower: '-1', upper: '' }, 'lower', 0, 0.1), 0)).toBe(true)
  expect(validRange({ lower: '12.34', upper: '' }, 0)).toBe(true)
})


test('修饰键步长回退及原始文本组合校验', () => {
  const step = { default: 100, 'alt+': 500, 'shift+alt+': 10 }
  expect(numberInputStep(step, { altKey: false, shiftKey: false })).toBe(100)
  expect(numberInputStep(step, { altKey: true, shiftKey: false })).toBe(500)
  expect(numberInputStep(step, { altKey: true, shiftKey: true })).toBe(10)
  expect(numberInputStep({ default: 4, 'alt+': 9 }, { altKey: true, shiftKey: true })).toBe(9)
  expect(numberInputPrecisionStep({ default: 100, 'alt+': 0.5, 'shift+alt+': 0.125 })).toBe(0.125)
  expect(normalizeNumberInput('10.5', numberInputPrecisionStep({ default: 100, 'alt+': 0.5 }))).toBe('10.5')
  const pattern = /^00\d$/g
  pattern.lastIndex = 2
  const even = (n: number) => n % 2 === 0
  expect(acceptsNumberText('002', pattern, even)).toBe(true)
  expect(acceptsNumberText('003', pattern, even)).toBe(false)
  expect(acceptsNumberText('2', pattern, even)).toBe(false)
  expect(pattern.lastIndex).toBe(2)
})

test('步长随当前基础值使用默认倍率，显式修饰键和整数模式优先', () => {
  const shift = { altKey: false, shiftKey: true }
  const alt = { altKey: true, shiftKey: false }
  const both = { altKey: true, shiftKey: true }

  expect(numberInputStep(100, shift)).toBe(1000)
  expect(numberInputStep(20, shift)).toBe(200)
  expect(numberInputStep(0.07, alt)).toBeCloseTo(0.007)
  expect(numberInputStep(1234567890123, alt)).toBe(123456789012.3)
  expect(numberInputStep(20, both)).toBe(2)
  expect(numberInputStep({ default: 20, 'shift+': 15, 'alt+': 500 }, shift)).toBe(15)
  expect(numberInputStep({ default: 20, 'alt+': 500 }, both)).toBe(500)
  expect(numberInputStep(0.2, alt, true)).toBe(1)
  expect(numberInputStep(2.6, undefined, true)).toBe(3)
  expect(numberInputPrecisionStep({ default: 1, 'shift+': 0.025 })).toBe(0.025)
  expect(numberInputPrecisionStep(0.01)).toBe(0.01)
})

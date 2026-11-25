/**
 * 数字控件的滑块位置与端点有效性计算。
 *
 * 只计算显示位置和范围关系，不读 DOM，也不提交业务值。
 *
 * NumberInput 与 RangeInput 共用同一套原值保持算法。
 */
import { isFinite, isObject } from '@edsolater/fnkit'
import { makeSourceable } from '@/foundation'
import type { NumberInputMode } from './NumberInput.prop'

export type RangeValue = { lower: string; upper: string }

/**
 * 按step十分之一的最细小数位收束有限数字，去尾零；编辑中的空值或非数字原样保留。
 */
export function normalizeNumberInput(value: string, step: number) {
  if (value === '' || !isFinite(Number(value))) return value
  const [coefficient, exponent] = step.toExponential().split('e')
  const decimals = Math.max(0, Math.min(20, (coefficient.split('.')[1]?.length ?? 0) - Number(exponent) + 1))
  return String(Number(Number(value).toFixed(decimals)))
}

/**
 * 将原始字符串裁剪为展示位置，空值或非有限值使用显示回退值。
 */
export function sliderPosition(value: string, minimum: number, maximum: number, fallback = minimum) {
  return value === '' || !isFinite(Number(value))
    ? fallback
    : Math.max(minimum, Math.min(maximum, Number(value)))
}

/**
 * 移动指定端点且不穿过另一端点，保留未修改端点的原值。
 */
export function moveRangeHandle(value: RangeValue, endpoint: 'lower' | 'upper', position: number, step: number) {
  const other = endpoint === 'lower' ? value.upper : value.lower
  const boundary = other === '' ? position : Number(other)
  const stepBoundary = Number(
    (
      (endpoint === 'lower' ? Math.floor(boundary / step + 1e-8) : Math.ceil(boundary / step - 1e-8)) * step
    ).toPrecision(12),
  )
  return {
    ...value,
    [endpoint]: String(endpoint === 'lower' ? Math.min(position, stepBoundary) : Math.max(position, stepBoundary)),
  }
}

/**
 * 检查有限数值、可选下界和端点次序；空端点表示不限。
 */
export function validRange(value: RangeValue, minimum?: number) {
  return (
    [value.lower, value.upper].every((text) => {
      if (text === '') return true
      const number = Number(text)
      return isFinite(number) && (minimum === undefined || number >= minimum)
    }) &&
    (value.lower === '' || value.upper === '' || Number(value.lower) <= Number(value.upper))
  )
}

/** 基础增量与可选的修饰键覆盖。 */
export type NumberInputStep = number | { default: number; 'shift+'?: number; 'alt+'?: number; 'shift+alt+'?: number }

/** 选择归一所需的最细显式步长，默认 Alt 细调已包含在归一的十分之一精度中。 */
export function numberInputPrecisionStep(step: NumberInputStep | undefined) {
  if (!isObject(step)) return step ?? 1
  const precision = (value: number) => {
    const [coefficient, exponent] = value.toExponential().split('e')
    return (coefficient.split('.')[1]?.length ?? 0) - Number(exponent)
  }
  return [step['shift+'], step['alt+'], step['shift+alt+']].reduce<number>(
    (best, value) => value !== undefined && precision(value) > precision(best) ? value : best,
    step.default,
  )
}
/**
 * 按当前基础步长和修饰键确定增量。整数模式将结果收束到至少 1 的整数。
 */
export function numberInputStep(
  step: NumberInputStep | undefined,
  event?: { altKey: boolean; shiftKey: boolean },
  integer = false,
) {
  const overrides = isObject(step) ? step : undefined
  const base = isObject(step) ? step.default : step ?? 1
  let increment = base
  if (event?.altKey) {
    const combined = event.shiftKey ? overrides?.['shift+alt+'] : undefined
    increment = combined ?? overrides?.['alt+'] ?? base / 10
  } else if (event?.shiftKey) {
    increment = overrides?.['shift+'] ?? base * 10
  }
  return integer ? Math.max(1, Math.round(increment)) : increment
}

/** 检查原始文本，正则状态不影响调用者。 */
export function acceptsNumberText(text: string, pattern?: RegExp, acceptValue?: (value: number, text: string) => boolean) {
  const value = Number(text)
  return text === '' || !isFinite(value) || ((!pattern || new RegExp(pattern.source, pattern.flags).test(text)) && (!acceptValue || acceptValue(value, text)))
}

/** 调整结果限制在当前范围内，再按交互步长归一。 */
export function formatAdjustedNumber(value: number, minimum: number, maximum: number, step: NumberInputStep | undefined) {
  return normalizeNumberInput(
    String(Math.max(minimum, Math.min(maximum, value))),
    numberInputPrecisionStep(step),
  )
}

/** 手动输入可使用的验证范围，缺省端点保持无界。 */
type NumberBounds<Limit = number | undefined> = { minimum: Limit; maximum: Limit }

/** 计算手动输入范围，整数模式同时遵守整数与符号边界。 */
export const createNumberInputBounds = makeSourceable(
  (mode: NumberInputMode | undefined, minimum: number | undefined, maximum: number | undefined): NumberBounds => {
    if (!mode) return { minimum, maximum }
    const integerMinimum = minimum === undefined ? undefined : Math.ceil(minimum)
    const integerMaximum = maximum === undefined ? undefined : Math.floor(maximum)
    return {
      minimum: mode === 'positive' ? Math.max(1, integerMinimum ?? 1) : mode === 'natural' ? Math.max(0, integerMinimum ?? 0) : integerMinimum,
      maximum: mode === 'negative' ? Math.min(-1, integerMaximum ?? -1) : integerMaximum,
    }
  },
)

/** 计算背景调值范围，整数模式同时遵守实际验证边界。 */
export const createNumberInputSliderBounds = makeSourceable(
  (mode: NumberInputMode | undefined, bounds: NumberBounds, sliderMin: number | undefined, sliderMax: number | undefined): NumberBounds<number> => {
    const { minimum, maximum } = bounds
    if (!mode) return { minimum: sliderMin ?? minimum ?? 0, maximum: sliderMax ?? maximum ?? 100 }
    const requestedMin = Math.ceil(sliderMin ?? minimum ?? (mode === 'negative' ? -100 : 0))
    const requestedMax = Math.floor(sliderMax ?? maximum ?? 100)
    return {
      minimum: Math.min(maximum ?? Infinity, Math.max(minimum ?? -Infinity, requestedMin)),
      maximum: Math.max(minimum ?? -Infinity, Math.min(maximum ?? Infinity, requestedMax)),
    }
  },
)

/** 计算背景填充百分比，显示位置的裁剪不回写输入值。 */
export const calculateSliderProgress = makeSourceable(
  ({ minimum, maximum }: NumberBounds<number>, negative: boolean, text: string) => {
    if (!(maximum > minimum)) return '0%'
    const position = sliderPosition(text, minimum, maximum, negative ? maximum : minimum)
    const distance = negative ? maximum - position : position - minimum
    return `${distance / (maximum - minimum) * 100}%`
  },
)

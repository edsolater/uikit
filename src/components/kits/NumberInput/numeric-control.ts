/**
 * 数字控件的滑块位置与端点有效性计算。
 *
 * 只计算显示位置和范围关系，不读 DOM，也不提交业务值。
 *
 * 滑块显示位置可以受限，手输原值仍保留。
 */
import { isFinite, isObject } from '@edsolater/fnkit'
import { src } from '@/foundation'
import type { NumberInputMode } from './NumberInput.prop'

export type RangeValue = { lower: string; upper: string }

/**
 * 按步长的十分之一确定小数位数，最多保留 20 位。空串或无法转成有限数时保留原文。
 * @param value - 编辑值
 * @param step - 决定保留精度的步长
 * @returns 去掉多余尾零的数字串
 */
export function normalizeNumberInput(value: string, step: number) {
  if (value === '' || !isFinite(Number(value))) return value
  const [coefficient, exponent] = step.toExponential().split('e')
  const decimals = Math.max(0, Math.min(20, (coefficient.split('.')[1]?.length ?? 0) - Number(exponent) + 1))
  return String(Number(Number(value).toFixed(decimals)))
}

/**
 * 根据输入值确定滑块位置。
 * @param value - 原始输入
 * @param minimum - 显示下限
 * @param maximum - 显示上限
 * @param fallback - 输入无效时的位置（默认取下限）
 * @returns 有效数字限制在上下界内，空字符串或非有限值直接用 fallback
 */
export function sliderPosition(value: string, minimum: number, maximum: number, fallback = minimum) {
  return value === '' || !isFinite(Number(value))
    ? fallback
    : Math.max(minimum, Math.min(maximum, Number(value)))
}

/**
 * 移动指定端点且不穿过另一端点，保留未修改端点的原值。
 * @param value - 当前区间
 * @param endpoint - 要移动的端点
 * @param position - 目标位置
 * @param step - 最小调整单位
 * @returns 调整后的区间
 * @example
 * moveRangeHandle({ lower: '2', upper: '5' }, 'lower', 8, 1) // 下限停在 '5'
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
 * @param value - 待检查的两个端点
 * @param minimum - 可选下界
 * @returns 区间是否有效
 * @example
 * validRange({ lower: '2', upper: '5' }) // true
 */
export function validRange(value: RangeValue, minimum?: number) {
  return (
    [value.lower, value.upper].every(
    // 允许暂时留空，非空时检查数值
    (text) => {
      if (text === '') return true
      const number = Number(text)
      return isFinite(number) && (minimum === undefined || number >= minimum)
    }) &&
    (value.lower === '' || value.upper === '' || Number(value.lower) <= Number(value.upper))
  )
}

/** 基础增量与可选的修饰键覆盖。 */
export type NumberInputStep = number | { default: number; 'shift+'?: number; 'alt+'?: number; 'shift+alt+'?: number }

/**
 * 选出需要保留最多小数位的步长。
 * @param step - 各操作方式的步长
 * @returns 用来确定精度的步长，未设置时为 1
 * @example
 * numberInputPrecisionStep(undefined) // 1
 */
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
 * 按当前基础步长和修饰键确定增量。整数模式下四舍五入，最小步长为 1。
 * @param step - 默认和修饰键步长
 * @param event - 当前修饰键状态
 * @param integer - 是否只允许整数
 * @returns 本次调整量
 * @example
 * numberInputStep(0.2, undefined, true) // 1，整数模式最少调整 1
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

/**
 * 判断能否接受这次输入。复制正则后再匹配，避免改变原正则的匹配位置。
 * @param text - 输入框里的原文
 * @param pattern - 限制原文格式，可省略
 * @param acceptValue - 进一步检查数值和原文，可省略
 * @returns 空串或转不成有限数时直接放行，其他输入须通过所有已提供的检查
 */
export function acceptsNumberText(text: string, pattern?: RegExp, acceptValue?: (value: number, text: string) => boolean) {
  const value = Number(text)
  return text === '' || !isFinite(value) || ((!pattern || new RegExp(pattern.source, pattern.flags).test(text)) && (!acceptValue || acceptValue(value, text)))
}

/**
 * 调整结果限制在当前范围内，再按交互步长归一。
 * @param value - 调整后的数值
 * @param minimum - 下界
 * @param maximum - 上界
 * @param step - 调整步长
 * @returns 先限制到上下界，再按步长精度舍入得到的数字串
 */
export function formatAdjustedNumber(value: number, minimum: number, maximum: number, step: NumberInputStep | undefined) {
  return normalizeNumberInput(
    String(Math.max(minimum, Math.min(maximum, value))),
    numberInputPrecisionStep(step),
  )
}

/** 手动输入可使用的验证范围，缺省端点保持无界。 */
type NumberBounds<Limit = number | undefined> = { minimum: Limit; maximum: Limit }

/** 计算手动输入范围，整数模式同时遵守整数与符号边界。 */
export const srcCreateNumberInputBounds = src(
  // 根据模式和上下限确定数值边界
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
export const srcCreateNumberInputSliderBounds = src(
  // 确定滑块范围，整数模式下限制在校验边界内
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
export const srcCalculateSliderProgress = src(
  // 按数值位置算填充比例，负数模式从右侧起算
  ({ minimum, maximum }: NumberBounds<number>, negative: boolean, text: string) => {
    if (!(maximum > minimum)) return '0%'
    const position = sliderPosition(text, minimum, maximum, negative ? maximum : minimum)
    const distance = negative ? maximum - position : position - minimum
    return `${distance / (maximum - minimum) * 100}%`
  },
)

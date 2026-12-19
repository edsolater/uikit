/** 颜色材料与环境的数值协议。
 *
 * 合成本次环境，并按材料自己的感知与适应目标求颜色。
 *
 * 材料保存颜色规则，环境只参与本次计算，不写入材料历史。
 */
import { isFunction } from '@edsolater/fnkit'
import { mix } from './tools/mix'

export interface OKLCH {
  lightness: number
  chroma: number
  hue: number
}

export interface ColorMaterial {
  /** 基色。 */
  base: OKLCH

  /** 省略等效于 1；base 不包含 Alpha。 */
  alpha?: number

  /** 各通道受环境影响的程度；省略的通道不响应。 */
  environmentSensitivities?: ColorEnvironmentSensitive

  /** 材料自己的环境明度目标；省略则向环境明度靠近，环境未提供明度时不求值。 */
  environmentTargets?: { lightness?: EnvironmentLightnessTarget }

  /** 承载内容的表面，或表面上的文字、图标等内容。 */
  purpose: 'surface' | 'content'
}

/**
 * 固定比例，或根据材料自身色值与合成环境计算比例；结果须在 0～1。
 * @param base - 材料自身的颜色
 * @param environment - 本次合成的环境
 * @returns 受环境影响的比例
 */
export type EnvironmentSensitivity =
  | number
  | ((base: Readonly<OKLCH>, environment: Readonly<ColorEnvironment>) => number)

/**
 * 固定明度目标，或根据材料当前色值与本次环境求目标；结果须为有限数值。
 * @param base - 材料自身的颜色
 * @param environment - 本次合成的环境
 * @returns 要达到的明度
 */
export type EnvironmentLightnessTarget =
  number | ((base: OKLCH, environment: ColorEnvironment) => number)

/** 材料的环境感知规则；每个通道都可读取自身全部 OKLCH 信息。 */
export interface ColorEnvironmentSensitive {
  lightness?: EnvironmentSensitivity
  chroma?: EnvironmentSensitivity
  hue?: EnvironmentSensitivity
}

export interface ColorEnvironment {
  /** 可选环境色；指定的通道按材料感知比例牵引最终色。 */
  tint?: Partial<OKLCH>
  influence?: {
    lightness?: number
    chroma?: number
    hue?: number
  }
}

/** 本次应用的环境及相对权重，不保存在颜色材料中。 */
export interface WeightedEnvironment {
  environment: ColorEnvironment
  weight: number
}

/** 直接传入环境时按权重 1 处理，也可明确指定相对权重。 */
export type EnvironmentInput = ColorEnvironment | WeightedEnvironment

/**
 * 按通道混合环境色和影响强度。没指定这个通道的环境不参与计算。
 * @param inputs - 参与混合的环境及权重
 * @returns 各通道加权后的环境
 * @example
 * combineEnvironment([environment]) // 单个环境保留各通道的值
 */
function combineEnvironment(
  inputs: readonly EnvironmentInput[],
): ColorEnvironment {
  const contributions = inputs.map(input =>
    'environment' in input ? input : { environment: input, weight: 1 },
  )
  if (
    contributions.some(item => !Number.isFinite(item.weight) || item.weight < 0)
  ) {
    throw new RangeError('环境权重必须是非负有限数值')
  }
  if (
    contributions.length > 0 &&
    !contributions.some(item => item.weight > 0)
  ) {
    throw new RangeError('本次环境至少需要一项正权重')
  }
  const result: ColorEnvironment = { tint: {}, influence: {} }
  for (const group of ['tint', 'influence'] as const) {
    for (const channel of ['lightness', 'chroma', 'hue'] as const) {
      const provided = contributions.filter(
        item =>
          item.environment[group]?.[channel] !== undefined && item.weight > 0,
      )
      if (provided.length === 0) continue
      const maximum = provided.reduce(
        (maximum, item) => Math.max(maximum, item.weight),
        0,
      )
      const weights = provided.map(item => item.weight / maximum)
      const total = weights.reduce((sum, weight) => sum + weight, 0)
      if (group === 'tint' && channel === 'hue') {
        result.tint!.hue = mixTintHue(provided, weights)
      } else {
        result[group]![channel] = provided.reduce(
          (sum, item, index) =>
            sum + item.environment[group]![channel]! * (weights[index] / total),
          0,
        )
      }
    }
  }
  return result
}

/**
 * 把环境色相转换成等彩度的材料，以色环最短路径混合，避免跨零度时取到反向色。
 * @param provided - 明确提供色相的正权重环境
 * @param weights - 对应环境的缩放权重
 * @returns 合成后的色相角
 * @example
 * mixTintHue(provided, [1, 1]) // 350° 与 10° 等权得到 0°
 */
function mixTintHue(provided: WeightedEnvironment[], weights: number[]) {
  return mix({
    colors: provided.map<ColorMaterial>(
      // 用相同明度和彩度承载各环境的色相
      item => ({
        base: { lightness: 0.5, chroma: 0.1, hue: item.environment.tint!.hue! },
        purpose: 'content',
      }),
    ),
    weights,
  }).base.hue
}

// =============================================================================
// 颜色计算
// =============================================================================

/**
 * 将本次传入的环境应用到颜色，返回可继续处理的颜色材料。
 *
 * 多环境只在本次应用时按权重合成；感知函数读取本次输入的 base 与合成环境。
 * 明度可向材料配置的目标靠近，其余通道向 tint 靠近；influence 缺省为 1。
 * 没传环境时原样返回。缺少感知规则或 tint 时，跳过该通道的环境调整。
 * 传入环境后，明度限制在 0～1，彩度不低于 0，色相转回一圈以内。
 *
 * 不修改输入，不保存环境历史；再次应用从返回材料的新 base 开始。
 *
 * @example
 * const changed = applyEnvironment(color, { environment: dark, weight: 3 }, { environment: warm, weight: 1 })
 * const changedAgain = applyEnvironment(changed, dark)
 * @param material - 要调整的材料
 * @param environments - 参与混合的环境及权重。权重须为非负有限数，传入环境时至少有一项大于 0
 * @returns 受环境影响后的颜色材料
 */
export function applyEnvironment<T extends ColorMaterial>(
  material: T,
  ...environments: EnvironmentInput[]
): T {
  if (environments.length === 0) return material
  const { base, environmentSensitivities } = material
  const combined = combineEnvironment(environments)
  const result = { ...base }
  for (const channel of ['lightness', 'chroma', 'hue'] as const) {
    const environmentTarget = combined.tint?.[channel]
    if (environmentTarget === undefined) continue
    const response = evaluateSensitivity(
      environmentSensitivities?.[channel],
      base,
      combined,
    )
    if (response === 0) continue
    const target =
      channel === 'lightness'
        ? (evaluateLightnessTarget(
            material.environmentTargets?.lightness,
            base,
            combined,
          ) ?? environmentTarget)
        : environmentTarget
    let difference = target - base[channel]
    if (channel === 'hue') difference = (((difference % 360) + 540) % 360) - 180
    result[channel] +=
      difference * (combined.influence?.[channel] ?? 1) * response
  }

  return {
    ...material,
    base: {
      lightness: Math.min(1, Math.max(0, result.lightness)),
      chroma: Math.max(0, result.chroma),
      hue: ((result.hue % 360) + 360) % 360,
    },
  }
}

/**
 * 根据材料自身色值与合成环境求感知比例；省略为 0，无效结果报错。
 * @param rule - 固定比例或计算方式
 * @param base - 材料原色
 * @param environment - 合成后的环境
 * @returns 材料受环境影响的比例
 */
export function evaluateSensitivity(
  rule: EnvironmentSensitivity | undefined,
  base: Readonly<OKLCH>,
  environment: Readonly<ColorEnvironment>,
): number {
  const response = isFunction(rule) ? rule(base, environment) : (rule ?? 0)
  if (!Number.isFinite(response) || response < 0 || response > 1) {
    throw new RangeError('环境感知比例必须是 0～1 之间的有限数值')
  }
  return response
}

/**
 * 读取本次环境明度与材料目标；缺环境明度时不调用规则，无效目标报错。
 * @param rule - 指定明度或计算方式
 * @param base - 材料原色
 * @param environment - 当前环境
 * @returns 目标明度，环境缺少明度时为 undefined
 * @example
 * evaluateLightnessTarget(undefined, base, environment) // 采用环境明度
 */
export function evaluateLightnessTarget(
  rule: EnvironmentLightnessTarget | undefined,
  base: OKLCH,
  environment: ColorEnvironment,
): number | undefined {
  if (environment.tint?.lightness === undefined) return undefined
  const target = isFunction(rule)
    ? rule(base, environment)
    : (rule ?? environment.tint.lightness)
  if (!Number.isFinite(target))
    throw new RangeError('材料环境明度目标必须是有限数值')
  return target
}

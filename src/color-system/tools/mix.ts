/** OKLCH 颜色材料混合。
 *
 * 合成色值、来源权重、环境感知与材料明度目标。
 *
 * 混合后仍是一份可继续处理、按本次环境求值的材料。
 */

import { isFunction } from '@edsolater/fnkit'
import {
  evaluateLightnessTarget,
  evaluateSensitivity,
  type ColorEnvironmentSensitive,
  type ColorMaterial,
} from '../core'

/** 色相沿色环的混合方向；默认最短路径。 */
export type HueInterpolation =
  'shorter' | 'longer' | 'increasing' | 'decreasing'

/** 材料混合配置；权重按 colors 顺序对应，省略时等权。 */
export interface MixOptions {
  colors: readonly ColorMaterial[]
  /** 每种颜色对应一个非负有限权重，至少一项大于零。 */
  weights?: readonly number[]
  hue?: HueInterpolation
  /** 归一化后权重大于零的材料用途不同时，须指定结果用途。 */
  purpose?: ColorMaterial['purpose']
}

/** 混合后的材料；来源与归一化权重保留，嵌套混合不展开。 */
export interface MixedColorMaterial extends ColorMaterial {
  sources: readonly { material: ColorMaterial; weight: number }[]
}

/**
 * 取得指定方向的色相角差，输入角度已归一化。
 * @param a - 起始色相
 * @param b - 目标色相
 * @param method - 绕色相环的方向
 * @returns 带方向的角度差（度）
 * @example
 * hueDifference(350, 10, 'increasing') // 20
 */
function hueDifference(a: number, b: number, method: HueInterpolation): number {
  let difference = b - a
  if (method === 'shorter') {
    if (difference > 180) difference -= 360
    else if (difference < -180) difference += 360
  } else if (method === 'longer') {
    if (difference > 0 && difference < 180) difference -= 360
    else if (difference > -180 && difference <= 0) difference += 360
  } else if (method === 'increasing') {
    if (difference < 0) difference += 360
  } else if (difference > 0) {
    difference -= 360
  }
  return difference
}

/**
 * 把色相转回一圈以内。
 * @param hue - 色相角度，可为负数或超过一圈
 * @returns 从 0° 起、不含 360° 的角度
 */
function wrapHue(hue: number): number {
  return ((hue % 360) + 360) % 360
}

/**
 * 按输入顺序混合任意数量的颜色材料，返回仍可响应环境的材料。
 *
 * 色值采用 CSS 的 OKLCH 插值：明度、彩度加权，色相默认走最短路径。
 * 无彩色借用另一方色相；多色的色相结果可能受输入顺序影响。
 * Alpha 单独加权，明度、彩度按 Alpha 预乘后混合；Alpha 为 1 时省略。
 * 环境感知规则按权重合成；函数保留到环境求值时，读取混合材料自身 base。
 * 省略的感知通道按 0 参与；这属于材料规则，不是 CSS 色值规则。
 * 来源有明度目标时按权重与感知比例合成，保持来源响应的加权效果。
 * 不舍入、不压缩色域，不改变输入；至少传入一种颜色。
 * @param colors - 按混合顺序排列的材料
 * @param options - 单独传入，指定颜色、相对权重、色相方向和结果用途
 * @returns 仍能响应环境的混合材料
 * @throws RangeError - 材料为空、色相方向无效、权重数量不匹配、权重非有限或为负、权重全为零。
 * @throws TypeError - 归一化后权重大于零的材料用途不同，且未指定结果用途。
 *
 * @example
 * const ink: ColorMaterial = { base: { lightness: 0.2, chroma: 0, hue: 0 }, purpose: 'content' }
 * const paper: ColorMaterial = { base: { lightness: 1, chroma: 0, hue: 0 }, purpose: 'surface' }
 * const muted = mix({ colors: [ink, paper], weights: [3, 1], purpose: 'content' })
 * mix(ink, muted) // 同为内容色，默认各占一半
 * // mix(ink, paper) 会因用途不同且未指定结果用途而抛出 TypeError
 */
export function mix(...colors: ColorMaterial[]): MixedColorMaterial
export function mix(options: MixOptions): MixedColorMaterial
// 混合颜色材料，保留各来源对环境的响应
export function mix(
  ...args: ColorMaterial[] | [MixOptions]
): MixedColorMaterial {
  const options: MixOptions =
    args.length === 1 && 'colors' in args[0]
      ? args[0]
      : { colors: args as ColorMaterial[] }
  const { colors, weights, hue = 'shorter' } = options
  const sources = weightedSources(colors, weights, hue)
  const first = sources[0].material
  const purpose = options.purpose ?? first.purpose
  if (
    !options.purpose &&
    sources.some(source => source.material.purpose !== purpose)
  ) {
    throw new TypeError('混合不同用途的材料时须指定 purpose')
  }

  const color = interpolateColor(sources, hue)
  const environmentSensitivities = mixSensitivities(sources)
  const environmentTargets = mixTargets(sources)
  return {
    ...color,
    environmentSensitivities,
    ...(environmentTargets ? { environmentTargets } : {}),
    purpose,
    sources,
  }
}

/**
 * 校验混合配置，按最大权重缩放后归一化，移除无贡献的材料。
 * @param colors - 顺序参与混合的材料
 * @param weights - 对应材料的相对权重，缺省等权
 * @param hue - 需要校验的色相插值方向
 * @returns 具有正权重的来源
 * @example
 * weightedSources([a, b], [0, 2], 'shorter') // 只保留 b，权重为 1
 */
function weightedSources(colors: MixOptions['colors'], weights: MixOptions['weights'], hue: HueInterpolation) {
  if (colors.length === 0) throw new RangeError('混合至少需要一种颜色')
  if (weights && weights.length !== colors.length)
    throw new RangeError('权重数量必须与颜色数量一致')
  if (!['shorter', 'longer', 'increasing', 'decreasing'].includes(hue)) {
    throw new RangeError('色相混合方向无效')
  }

  const rawWeights = colors.map((_, index) => weights?.[index] ?? 1)
  let maximum = 0
  for (const weight of rawWeights) {
    if (!Number.isFinite(weight) || weight < 0)
      throw new RangeError('权重必须是有限的非负数')
    maximum = Math.max(maximum, weight)
  }
  if (maximum === 0) throw new RangeError('至少一种颜色的权重须大于零')
  const scaled = rawWeights.map(weight => weight / maximum)
  const total = scaled.reduce((sum, weight) => sum + weight, 0)
  return colors
    .map((material, index) => ({ material, weight: scaled[index] / total }))
    .filter(source => source.weight > 0)
}

/**
 * 按材料顺序在预乘透明度的空间插值，最后还原明度和彩度。
 * @param sources - 已归一化的正权重材料
 * @param hue - 色相角的插值方向
 * @returns 基色及非完全不透明时的透明度
 * @example
 * interpolateColor(sources, 'shorter') // 沿色环较短的方向插值
 */
function interpolateColor(sources: MixedColorMaterial['sources'], hue: HueInterpolation) {
  const first = sources[0].material
  let mixedAlpha = first.alpha ?? 1
  let lightness = first.base.lightness * mixedAlpha
  let chroma = first.base.chroma * mixedAlpha
  // CSS 将彩度极低的色相视为无作用；缺失色相由另一方补足。
  let angle: number | undefined =
    first.base.chroma <= 0.000004 ? undefined : wrapHue(first.base.hue)
  let accumulated = sources[0].weight
  for (const { material, weight } of sources.slice(1)) {
    const t = weight / (accumulated + weight)
    const next =
      material.base.chroma <= 0.000004 ? undefined : wrapHue(material.base.hue)
    if (angle === undefined) angle = next
    else if (next !== undefined)
      angle = wrapHue(angle + hueDifference(angle, next, hue) * t)
    const nextAlpha = material.alpha ?? 1
    lightness += (material.base.lightness * nextAlpha - lightness) * t
    chroma += (material.base.chroma * nextAlpha - chroma) * t
    mixedAlpha += (nextAlpha - mixedAlpha) * t
    accumulated += weight
  }

  return {
    base: {
      lightness: mixedAlpha > 0 ? lightness / mixedAlpha : lightness,
      chroma: mixedAlpha > 0 ? chroma / mixedAlpha : chroma,
      hue: angle ?? 0,
    },
    ...(mixedAlpha === 1 ? {} : { alpha: mixedAlpha }),
  }
}

/**
 * 按通道合并材料的感知规则，有动态来源的通道留到应用环境时求值。
 * @param sources - 已归一化的正权重材料
 * @returns 混合材料声明的各通道感知规则
 * @example
 * mixSensitivities(sources) // 全部来源都未声明的通道保持缺省
 */
function mixSensitivities(sources: MixedColorMaterial['sources']) {
  const environmentSensitivities: ColorEnvironmentSensitive = {}
  for (const channel of ['lightness', 'chroma', 'hue'] as const) {
    if (
      !sources.some(
        source =>
          source.material.environmentSensitivities?.[channel] !== undefined,
      )
    )
      continue
    if (
      sources.some(source =>
        isFunction(source.material.environmentSensitivities?.[channel]),
      )
    ) {
      environmentSensitivities[channel] = (base, environment) =>
        sources.reduce(
          // 累加各材料对环境的加权响应
          (sum, { material, weight }) =>
            sum +
            evaluateSensitivity(
              material.environmentSensitivities?.[channel],
              base,
              environment,
            ) *
              weight,
          0,
        )
    } else {
      environmentSensitivities[channel] = sources.reduce(
        // 累加各材料对环境的加权响应
        (sum, { material, weight }) =>
          sum +
          evaluateSensitivity(
            material.environmentSensitivities?.[channel],
            material.base,
            {},
          ) *
            weight,
        0,
      )
    }
  }
  return environmentSensitivities
}

/**
 * 仅在来源指定明度目标时建立动态目标，按当前环境响应分配贡献。
 * @param sources - 已归一化的正权重材料
 * @returns 延迟求值的目标，所有来源均未声明时缺省
 * @example
 * mixTargets(sources)?.lightness // 取得明度目标计算函数，未声明时为 undefined
 */
function mixTargets(sources: MixedColorMaterial['sources']): ColorMaterial['environmentTargets'] {
  return sources.some(
    source => source.material.environmentTargets?.lightness !== undefined,
  )
    ? {
        // 按各来源对环境的响应加权计算明度
        lightness: (base, environment) => {
          let totalResponse = 0
          let weightedTarget = 0
          for (const { material, weight } of sources) {
            const response =
              evaluateSensitivity(
                material.environmentSensitivities?.lightness,
                base,
                environment,
              ) * weight
            if (response === 0) continue
            const target = evaluateLightnessTarget(
              material.environmentTargets?.lightness,
              base,
              environment,
            )
            if (target === undefined) continue
            totalResponse += response
            weightedTarget += target * response
          }
          return totalResponse > 0
            ? weightedTarget / totalResponse
            : (environment.tint?.lightness ?? base.lightness)
        },
      }
    : undefined
}

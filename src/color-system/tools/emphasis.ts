/**
 * 颜色强调处理。
 *
 * 让近处颜色更清晰、远处颜色逐渐褪入环境。
 *
 * 同步调整材料的环境感知，供后续颜色处理与环境求值使用。
 */
import { isFunction } from '@edsolater/fnkit'
import {
  evaluateLightnessTarget,
  evaluateSensitivity,
  type ColorEnvironment,
  type ColorEnvironmentSensitive,
  type ColorMaterial,
  type OKLCH,
} from '../core'

/**
 * 调整颜色的强调程度。
 * 正数让颜色更突出，负数让颜色融入环境，0 级返回原材料对象。
 *
 * 整数用于色阶，小数用于平滑过渡。环境只作参照，不追加贡献。
 * 返回材料仍可响应环境；Alpha 与用途不变，不保存参照环境。
 * 级别为负时，材料的明度目标也逐渐靠近环境明度。正级别保留原目标。
 *
 * @example
 * const near = emphasis(color, environment, 1)
 * const far = emphasis(color, environment, -1)
 * @param color - 原材料
 * @param environment - 衬托颜色的环境
 * @param level - 正数突出颜色，负数融入环境
 * @returns 调整后的材料
 */
export function emphasis<T extends ColorMaterial>(
  color: T,
  environment: ColorEnvironment,
  level: number,
): T {
  if (!Number.isFinite(level)) throw new RangeError('强调级数必须是有限数值')
  if (level === 0) return color

  const target = emphasisTarget(color.base, environment, level)
  const progress = emphasisProgress(level)
  const base = transitionColor(color.base, target, progress)
  const environmentSensitivities = adjustEnvironmentSensitivities(
    color,
    environment,
    level,
    progress,
  )
  const lightnessTarget = color.environmentTargets?.lightness
  const environmentTargets =
    level < 0 && lightnessTarget !== undefined
      ? {
          ...color.environmentTargets,
          /**
           * 按当前环境重新计算强调后的明度目标。
           * @param currentBase - 当前材料原色
           * @param currentEnvironment - 本次求值的环境
           * @returns 调整后的目标明度
           * @example
           * evaluateLightnessTarget(environmentTargets?.lightness, base, environment) // 按当前环境求目标明度
           */
          lightness: (
            currentBase: OKLCH,
            currentEnvironment: ColorEnvironment,
          ) => {
            const ambient =
              currentEnvironment.tint?.lightness ?? currentBase.lightness
            const target =
              evaluateLightnessTarget(
                lightnessTarget,
                currentBase,
                currentEnvironment,
              ) ?? currentBase.lightness
            return target + (ambient - target) * progress
          },
        }
      : color.environmentTargets

  return {
    ...color,
    base,
    environmentSensitivities,
    ...(environmentTargets ? { environmentTargets } : {}),
  }
}

/**
 * 选取目标色。淡化时靠近环境色，强调时让彩色更鲜艳、灰色更分明。
 * @param base - 起始色
 * @param environment - 参照环境
 * @param level - 强调程度，负值表示淡化
 * @returns 强调或淡化的目标色
 * @example
 * emphasisTarget(base, environment, -1) // 目标色靠近环境色
 */
function emphasisTarget(
  base: OKLCH,
  environment: ColorEnvironment,
  level: number,
): OKLCH {
  if (level < 0)
    return {
      lightness: environment.tint?.lightness ?? base.lightness,
      chroma: environment.tint?.chroma ?? base.chroma,
      hue: environment.tint?.hue ?? base.hue,
    }
  if (base.chroma === 0) {
    return {
      ...base,
      lightness: base.lightness >= (environment.tint?.lightness ?? 0.5) ? 1 : 0,
    }
  }
  return {
    // 增加自身明度的 15% × 剩余明度空间，暗部与亮部都少推，避免一路漂白。
    lightness: base.lightness + 0.15 * base.lightness * (1 - base.lightness),
    // 清晰端点比自身多 30% 彩度；这是待视觉验收的增强幅度，不是显示上限。
    chroma: base.chroma * 1.3,
    hue: base.hue,
  }
}

/**
 * 把强调级别换算成混色比例。离 0 越远，越接近目标色。
 * @param level - 强调级别，正负只影响方向，这里只看绝对值
 * @returns 混入目标色的比例，0 级不混色
 */
function emphasisProgress(level: number): number {
  // 0.7 拉开级差：1 级推进约 22%，2 级约 69%；三次方使 0 附近平缓起步。
  return Math.tanh(0.7 * Math.abs(level)) ** 3
}

/**
 * 混合两种颜色。灰色不改变另一种颜色的色相。
 * @param base - 起始色
 * @param target - 终点色
 * @param progress - 从起点到终点的比例
 * @returns 当前进度对应的颜色
 * @example
 * transitionColor(base, target, 0.5) // 取过渡中点
 */
function transitionColor(base: OKLCH, target: OKLCH, progress: number): OKLCH {
  const baseAngle = (base.hue * Math.PI) / 180
  const targetAngle = (target.hue * Math.PI) / 180
  const a =
    base.chroma * Math.cos(baseAngle) * (1 - progress) +
    target.chroma * Math.cos(targetAngle) * progress
  const b =
    base.chroma * Math.sin(baseAngle) * (1 - progress) +
    target.chroma * Math.sin(targetAngle) * progress
  return {
    lightness: base.lightness + (target.lightness - base.lightness) * progress,
    chroma: Math.hypot(a, b),
    hue:
      base.hue === target.hue || target.chroma === 0
        ? base.hue
        : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360,
  }
}

/**
 * 强调时减弱环境影响，淡化时增强。动态规则在使用时按当前颜色计算。
 * @param color - 原材料
 * @param environment - 当前环境
 * @param level - 强调方向和程度
 * @param progress - 调整比例
 * @returns 各通道新的环境感知规则
 * @example
 * adjustEnvironmentSensitivities(color, environment, level, progress) // 正向强调时减弱环境影响
 */
function adjustEnvironmentSensitivities(
  color: ColorMaterial,
  environment: ColorEnvironment,
  level: number,
  progress: number,
): ColorEnvironmentSensitive {
  const sensitivities: ColorEnvironmentSensitive = {}

  /**
   * 按进度调整环境影响，强调时向 0 靠近，淡化时向 1 靠近。
   * @param response - 原来的环境影响比例
   * @returns 调整后的感知比例
   */
  function adjust(response: number): number {
    return level < 0
      ? response + (1 - response) * progress
      : response * (1 - progress)
  }

  for (const channel of ['lightness', 'chroma', 'hue'] as const) {
    const rule = color.environmentSensitivities?.[channel]
    sensitivities[channel] = isFunction(rule)
      ? (base, combined) => adjust(evaluateSensitivity(rule, base, combined))
      : adjust(evaluateSensitivity(rule, color.base, environment))
  }
  return sensitivities
}

/** CSS 动画内容与按需帧定义。 */
import { assert, isString } from '@edsolater/fnkit'
import { condition } from '../../condition'
import type { Rules } from '../../rule'
import { arraySequenceToCSSString, createJSSContent, type JSSValuable, type JSSValue } from '../../content'

/**
 * 动画名称；使用时提供帧定义。
 * @param name - 供动画声明引用的名称
 * @param frames - 各关键帧的样式
 * @returns 引用时带出帧定义的动画名
 */
export function animationName(name: string, frames: Rules): JSSValue {
  assert(isString(name), 'animationName 的名称必须是字符串。')
  return {
    onFirstScan: () => [[[condition(`@keyframes ${name}`)], undefined, frames]],
    toCSSString: () => name,
  }
}

/** 单条动画配置。 */
export interface AnimationParts {
  name: JSSValuable
  duration: JSSValuable
  easing?: JSSValuable
  delay?: JSSValuable
  iterations?: JSSValuable
  direction?: JSSValuable
  fillMode?: JSSValuable
  playState?: JSSValuable
}

/**
 * 延迟生成动画内容。
 * @param parts - 动画名、持续时间和可选播放参数
 * @returns 动画简写表达式
 * @example
 * animationValue({ name: 'fade', duration: '1s' }) // 声明时长一秒的 fade 动画
 */
export function animationValue(parts: AnimationParts): JSSValue {
  /**
   * 读取最新的动画配置，供依赖收集和简写输出共用。
   * @returns 按简写顺序排列的值，未指定的可选项为 undefined
   * @example
   * // parts 为 { name: 'fade', duration: '1s' }。
   * values().slice(0, 2) // ['fade', '1s']
   */
  const values = () => [
    parts.name,
    parts.duration,
    parts.easing,
    parts.delay,
    parts.iterations,
    parts.direction,
    parts.fillMode,
    parts.playState,
  ]
  return createJSSContent(
    resolve => arraySequenceToCSSString(values(), resolve) ?? '',
    values,
  )
}

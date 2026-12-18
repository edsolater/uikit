/** CSS 动画内容与按需帧定义。 */
import { assert, isString } from '@edsolater/fnkit'
import { condition } from '../../condition'
import type { Rules } from '../../rule'
import { token, type Token, type TokenInput } from '../../token/core'

/**
 * 动画名称；使用时提供帧定义。
 * @param name - 供动画声明引用的名称
 * @param frames - 各关键帧的样式
 * @returns 引用时带出帧定义的动画名
 */
export function animationName(name: string, frames: Rules): Token {
  assert(isString(name), 'animationName 的名称必须是字符串。')
  return token(name, {
    onFirstScan: () => [[[condition(`@keyframes ${name}`)], undefined, frames]],
  })
}

/** 单条动画配置。 */
export interface AnimationParts {
  name: TokenInput
  duration: TokenInput
  easing?: TokenInput
  delay?: TokenInput
  iterations?: TokenInput
  direction?: TokenInput
  fillMode?: TokenInput
  playState?: TokenInput
}

/**
 * 延迟生成动画内容。
 * @param parts - 动画名、持续时间和可选播放参数
 * @returns 动画简写 Token
 * @example
 * animationValue({ name: 'fade', duration: '1s' }) // 声明时长一秒的 fade 动画
 */
export function animationValue(parts: AnimationParts): Token {
  return token(parts, {
    dependencies: current => Object.values(current),
    // 按 CSS 简写顺序拼接动画参数
    toCSSString: (current, resolve) =>
      [
        resolve(current.name),
        resolve(current.duration),
        resolve(current.easing),
        resolve(current.delay),
        resolve(current.iterations),
        resolve(current.direction),
        resolve(current.fillMode),
        resolve(current.playState),
      ]
        .filter(part => part !== undefined)
        .join(' '),
  })
}

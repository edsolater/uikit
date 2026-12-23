/** CSS 过渡内容。 */
import { propertyName, type JSSKey } from '../../key'
import { arraySequenceToCSSString, createJSSContent, type JSSValue, type JSSValuable } from '../../content'

/** 目标、时长、缓动与可选延迟。 */
export type Transition = [
  key: JSSKey,
  duration: JSSValuable,
  easing: JSSValuable,
  delay?: JSSValuable,
]

/**
 * 延迟生成多项过渡。
 * @param items - 各属性的持续时间、缓动和延迟
 * @returns 包含多项过渡的表达式
 * @example
 * transitionValue(['opacity', '1s', 'linear']) // 透明度线性过渡一秒
 */
export function transitionValue(...items: Transition[]): JSSValue {
  return createJSSContent(
    // 将每项过渡写成 opacity 1s linear 这样的片段，再用逗号连接。
    resolve =>
      items
        .map(([key, duration, easing, delay]) =>
          arraySequenceToCSSString([propertyName(key), duration, easing, delay], resolve),
        )
        .join(', '),
    () => items.flatMap(([, duration, easing, delay]) => [duration, easing, delay]),
  )
}

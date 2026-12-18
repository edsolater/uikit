/** CSS 过渡内容。 */
import { propertyName, type JSSKey } from '../../key'
import { token, type Token, type TokenInput } from '../../token'

/** 目标、时长、缓动与可选延迟。 */
export type Transition = [
  key: JSSKey,
  duration: TokenInput,
  easing: TokenInput,
  delay?: TokenInput,
]

/**
 * 延迟生成多项过渡。
 * @param items - 各属性的持续时间、缓动和延迟
 * @returns 包含多项过渡的 Token
 * @example
 * transitionValue(['opacity', '1s', 'linear']) // 透明度线性过渡一秒
 */
export function transitionValue(...items: Transition[]): Token<Transition[]> {
  return token<Transition[]>(items, {
    dependencies: items =>
      items.flatMap(([, duration, easing, delay]) => [duration, easing, delay]),
    // 分别格式化过渡参数，再用逗号连接
    toCSSString: (items, resolve) =>
      items
        .map(
        // 拼接过渡属性、时长、缓动和延迟
        ([key, duration, easing, delay]) =>
          [
            propertyName(key),
            resolve(duration),
            resolve(easing),
            resolve(delay),
          ]
            .filter(part => part !== undefined)
            .join(' '),
        )
        .join(', '),
  })
}

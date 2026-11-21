import type { StateView } from '../state-view'

/**
 * 将状态视图的当前值转换为字符串，并保留后续响应式更新。
 * @example
 * const text = toStateString(createState(false))
 * val(text) // 'false'
 */
export function toStateString(
  state: StateView<boolean>,
): StateView<'true' | 'false'>
export function toStateString<T>(state: StateView<T>): StateView<string>
export function toStateString<T>(state: StateView<T>): StateView<string> {
  return state._map(String)
}

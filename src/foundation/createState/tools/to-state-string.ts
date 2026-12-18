/**
 * State 的字符串转换入口。
 *
 * 保留输入的响应式更新，供需要字符串状态的调用点使用。
 */
import type { State } from './state'
import { state } from './state'

/**
 * 把 State 的当前值转成字符串，并跟踪后续变化。
 * 布尔状态映射为字符串字面量 true 或 false。
 * @param node - 要读取的 State
 * @returns 随原值更新的字符串 State
 */
export function toStateString(node: State<boolean>): State<'true' | 'false'>

/**
 * 把任意 State 的完成值转换为字符串，保留后续更新。
 */
export function toStateString<T>(node: State<T>): State<string>

export function toStateString<T>(node: State<T>): State<string> | State<'true' | 'false'> {
  return state(node, String)
}

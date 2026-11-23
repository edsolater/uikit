/**
 * State 的字符串转换入口。
 *
 * 保留输入的响应式更新，供需要字符串状态的调用点使用。
 */
import type { State } from '../state-proxy'
import { state } from './state'

/**
 * 将 State 的当前值转为字符串，并保留后续响应式更新。
 * 布尔状态映射为字符串字面量 true 或 false。
 */
export function toStateString(node: State<boolean>): State<'true' | 'false'>

/**
 * 把任意 State 的完成值转换为字符串，保留后续更新。
 */
export function toStateString<T>(node: State<T>): State<string>

/**
 * 将完成值转成字符串，保留后续更新。
 */
export function toStateString<T>(node: State<T>): State<string> | State<'true' | 'false'> {
  return state(node, String)
}

import type { State } from '../state'
import { state } from './state'

/** 将 State 的当前值转为字符串，并保留后续响应式更新。 */
export function toStateString(source: State<boolean>): State<'true' | 'false'>
export function toStateString<T>(source: State<T>): State<string>
export function toStateString<T>(source: State<T>): State<string> {
  return state(source, String)
}

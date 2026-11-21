import type { Val } from '../read'
import { createState, type State } from '../state'

/** 省略 mapper 时返回原 State，保留节点身份、类型与插件。 */
export function derive<S extends State>(base: S): S
/**
 * 从已有 State 派生一个新的 State，派生结果可以作为下一次派生的起点。
 * mapper 在 untrack 中运行，读取其他节点只取当时的值；返回的 State 会持续驱动派生结果。
 * @example
 * const doubled = derive(count, value => value * 2)
 */
export function derive<T, U>(base: State<T>, mapper: (value: T) => U): State<Val<U>>
export function derive<T, U>(base: State<T>, mapper?: (value: T) => U) {
  if (!mapper) return base
  return createState(base, { map: mapper })
}

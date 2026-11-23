/** 第三方只读 accessor 的 State 接入口。 */
import type { Accessor } from 'solid-js'
import { createStateFromSignal } from './createStateFromSignal'

/**
 * 仅用于把第三方原生 accessor 接入 State，供业务按 State 协议读取和切片。
 * 传入空 setter 复用同一桥接；set 不会写回第三方，后续来源更新仍会覆盖本地值。
 *
 * @example
 * const count = createStateFromAccessor(readCount)
 * val(count) // 读取第三方当前值。
 */
export function createStateFromAccessor<T>(accessor: Accessor<T>) {
  return createStateFromSignal(accessor, () => {})
}

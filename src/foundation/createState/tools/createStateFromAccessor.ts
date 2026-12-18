/** 第三方只读 accessor 的 State 接入口。 */
import type { Accessor } from 'solid-js'
import { createStateFromSignal } from './createStateFromSignal'

/**
 * 把第三方只读信号接入 State。本地写入不会改动原信号，下次信号更新时会覆盖本地值。
 * @param accessor - 读取原信号
 * @returns 跟随原信号更新的 State
 * @example
 * const count = createStateFromAccessor(() => 2)
 * val(count) // 2
 */
export function createStateFromAccessor<T>(accessor: Accessor<T>) {
  return createStateFromSignal(accessor, () => {})
}

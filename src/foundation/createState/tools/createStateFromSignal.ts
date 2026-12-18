/** 第三方 accessor／setter 与 State 的读写桥接。 */
import type { Accessor } from 'solid-js'
import { createState } from './createState'
import type { Val } from './val'

/**
 * 把第三方信号接入 State。调用 set 后立即把当前可用的值写回原信号。
 * 遇到异步更新时先写回已算出的部分，异步完成后不会再补写。
 * @param accessor - 读取原信号
 * @param setter - 把当前值写回原信号（只读来源用 createStateFromAccessor）
 * @returns 与原信号联动的 State
 * @example
 * // readCount 当前返回 2
 * const count = createStateFromSignal(readCount, setCount)
 * count.set(n => n + 1) // 调用 setCount(3)
 */
export function createStateFromSignal<T>(
  accessor: Accessor<T>,
  setter: (value: Val<T>) => unknown,
) {
  const node = createState(accessor)

  /** 先保存原方法，避免写回时递归调用自己。 */
  const set = node.set

  /** 写回当前可用值后返回原节点，方便继续调用 set。 */
  node.set = dispatch => {
    // 首次写入也先接通来源，后续第三方更新继续传入本节点。
    node.collapse()
    set(dispatch)
    setter(node.collapse())
    return node
  }

  return node
}

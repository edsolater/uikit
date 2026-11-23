/** 第三方 accessor／setter 与 State 的读写桥接。 */
import type { Accessor } from 'solid-js'
import { createState } from './createState'
import type { Val } from '../read'

/**
 * 仅用于把第三方原生 accessor／setter 接入 State，供业务统一使用 State 语法。
 * 读取跟随 accessor；set 先接通来源，再登记更新并立即坍缩，将当前同步完成值交给 setter。
 * 异步阻挡时交付同步前缀，后续异步完成不自动再次写入 setter。
 * accessor 和 setter 均为必填；只读第三方来源使用 createStateFromAccessor。
 *
 * @example
 * const count = createStateFromSignal(readCount, setCount)
 * val(count) // 读取 readCount。
 * count.set(n => n + 1) // State 算出新值后交给 setCount。
 */
export function createStateFromSignal<T>(
  accessor: Accessor<T>,
  setter: (value: Val<T>) => unknown,
) {
  /** 持续跟随第三方读取端的节点。 */
  const node = createState(accessor)

  /** State 原有的待办登记入口。 */
  const set = node.set

  /** 每次成立的桥接写入立即求出当前值，保持 State 的链式调用。 */
  node.set = dispatch => {
    // 首次写入也先接通来源，后续第三方更新继续传入本节点。
    node.collapse()
    set(dispatch)
    setter(node.collapse())
    return node
  }

  return node
}

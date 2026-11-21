/** StateView 的读取协议、品牌与身份判断。 */
import type { val, Val } from './read'
import type { derive } from './tools/derive'

export const stateViewBrand = Symbol('StateView')

export interface StateView<T = any> {
  /**
   * 读取状态视图的当前值。
   * @deprecated 状态系统内部接口。业务代码请使用 {@link val} 读取当前值。
   */
  _read(): T

  /** 确定对象是 StateView，供 isStateView() 使用。 */
  [stateViewBrand]: true

  /**
   * 创建一个新的派生 StateView。
   * @deprecated 状态系统内部接口。业务代码请使用 {@link derive} 派生状态。
   */
  _map<U>(toNew: (value: T) => U): StateView<Val<U>>
}

/**
 * 判断未知值是否为 StateView。
 */
export function isStateView(value: unknown): value is StateView {
  return (value as StateView | null | undefined)?.[stateViewBrand] === true
}

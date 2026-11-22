/** State 实例之间的来源通知与读取。内部方法的键仅在 Foundation 内部使用。 */
import type { State } from './state'

/** 内部方法的键，取得跟随本次执行范围直到完成的读取函数。 */
export const getCompletionReader = Symbol('getCompletionReader')

/** 内部方法的键，供依赖方订阅这个 State 的输入失效。 */
export const onInputInvalidated = Symbol('onInputInvalidated')

/** 内部方法的键，供 Props 查询解包前的直接声明。 */
export const readDirectDeclarationKey = Symbol('readDirectDeclaration')

/**
 * 返回当前生效的直接声明，供 Props 决定是否合并补充来源。
 * 声明是 State 时保留实例，显式写入 undefined 时返回 undefined。
 */
export function readDirectDeclaration(state: State): unknown {
  return state[readDirectDeclarationKey]()
}

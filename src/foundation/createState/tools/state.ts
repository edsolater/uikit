import { isFunction, type ResultValue } from '@edsolater/fnkit'
import { untrack } from 'solid-js'
import type { Val } from '../read'
import { createState, isState, type State } from '../state'

type StateMap<S, U> = (value: Val<S>) => U
type Defaulted<S, D> = Exclude<Val<S>, null | undefined> | Val<ResultValue<D>>

/** 取得 State。已有节点原样返回，保留身份、插件和类型。 */
export function state<S extends State>(source: S): S
/** 普通函数保留为数据；主动计算使用 createState 声明。 */
export function state<S>(source: S): State<Val<S>>
/** mapper 在 untrack 中执行，返回来源持续跟随；函数第二参数是 map 的简写。 */
export function state<S, U>(source: S, mapper: StateMap<S, U>): State<Val<U>>
export function state<S, U>(source: S, options: { map: StateMap<S, U>; defaultValue?: never }): State<Val<U>>
/** 默认值用于映射后的完成值，只在 null／undefined 时选中，函数默认值按需执行。 */
export function state<S, U, const D>(source: S, options: { map: StateMap<S, U>; defaultValue: D }): State<Defaulted<U, D>>
export function state<S, const D>(source: S, options: { defaultValue: D; map?: never }): State<Defaulted<S, D>>
export function state<S extends State>(source: S, options: { map?: never; defaultValue?: never }): S
export function state<S>(source: S, options: { map?: never; defaultValue?: never }): State<Val<S>>
export function state(
  source: unknown,
  optionsOrMap?: ((value: any) => unknown) | { map?: (value: any) => unknown; defaultValue?: unknown },
): State {
  const options = typeof optionsOrMap === 'function' ? { map: optionsOrMap } : optionsOrMap
  // 来源只转换一次；已有节点保留身份，普通函数保留为数据。
  let node = untrack(() => isState(source))
    ? source as State
    : createState(untrack(() => isFunction(source)) ? () => source : source)

  if (options?.map) node = createState(node, { map: options.map })

  // 默认值读取映射的完成结果，避免等待恢复时重跑 mapper。
  // 默认函数的依赖属于选中后的计算节点，不参与 mapper 的 untrack 计算。
  if (options && 'defaultValue' in options)
    return createState(node, {
      map: value => {
        if (value != null) return value
        const defaultValue = options.defaultValue
        return isFunction(defaultValue) ? createState(defaultValue) : defaultValue
      },
    })
  return node
}

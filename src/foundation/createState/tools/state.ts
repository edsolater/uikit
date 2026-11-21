/**
 * 来源声明与轻量计算工具。
 *
 * state 表达“取得这个来源的 State”：已有节点复用身份，普通值和计算来源交给 createState。
 * 业务主动建立并控制根节点时使用 createState；读取、跟随和模板计算使用 state 表达来源。
 * 两者共用同一套队列和原生作用域，按读取或控制的用途选择入口，不额外划分只读类型。
 * 本工具负责组织来源、映射和默认值，节点的读写、按需计算与生命周期由底层统一管理。
 */
import { isFunction, type ResultValue } from '@edsolater/fnkit'
import { untrack } from 'solid-js'
import type { Val } from '../read'
import { createState, isState, type State } from '../state'

/** 已有 State 保留来源身份；函数来源只求值一层，返回的函数仍是数据。 */
type StateValue<S> = S extends State
  ? Val<S>
  : S extends (...args: never[]) => infer Value
    ? Val<Value>
    : Val<S>
type StateMap<S, U> = (value: StateValue<S>) => U
type Defaulted<S, D> = Exclude<Val<S>, null | undefined> | Val<ResultValue<D>>

/** 取得 State。已有节点原样返回，保留身份、插件和类型。 */
export function state<S extends State>(source: S): S
/** 函数来源以零参数按需调用并跟随实际读取的依赖，重复读取复用完成结果。函数数据用 state(() => handler) 交付。 */
export function state<S>(source: S): State<StateValue<S>>
/** mapper 在 untrack 中执行，返回来源持续跟随；函数第二参数是 map 的简写。 */
export function state<S, U>(source: S, mapper: StateMap<S, U>): State<Val<U>>
export function state<S, U>(source: S, options: { map: StateMap<S, U>; defaultValue?: never }): State<Val<U>>
/** 默认值用于映射后的完成值，只在 null／undefined 时选中，函数默认值按需执行。 */
export function state<S, U, const D>(source: S, options: { map: StateMap<S, U>; defaultValue: D }): State<Defaulted<U, D>>
export function state<S, const D>(source: S, options: { defaultValue: D; map?: never }): State<Defaulted<StateValue<S>, D>>
export function state<S extends State>(source: S, options: { map?: never; defaultValue?: never }): S
export function state<S>(source: S, options: { map?: never; defaultValue?: never }): State<StateValue<S>>
export function state(
  source: unknown,
  optionsOrMap?: ((value: any) => unknown) | { map?: (value: any) => unknown; defaultValue?: unknown },
): State {
  // mapper 简写和 options 汇入同一处理链，保持映射与默认值的顺序一致。
  const options = typeof optionsOrMap === 'function' ? { map: optionsOrMap } : optionsOrMap
  // 来源只转换一次。身份探测在 untrack 中进行，字段消费发生在真正读取来源时。
  let node = untrack(() => isState(source))
    ? source as State
    : createState(source)

  // 映射节点接住明确的上游，首次读取前的来源更新也能接管它；底层在 untrack 中执行 mapper。
  if (options?.map) node = createState(node, { map: options.map })

  // 默认值读取映射的完成结果，避免等待恢复时重跑 mapper。
  // 普通默认来源由核心直接读取；函数默认值拥有自己的计算依赖，仅在缺省分支选中时创建节点。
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

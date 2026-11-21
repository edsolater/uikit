import { isFunction, type ResultValue } from '@edsolater/fnkit'
import { val, type Val } from '../read'
import { createState, isState, type State } from '../state'

/** 取得可以持续读写、派生的 State。对已有节点调用具有幂等性，保留节点身份和插件。 */
export function state<S extends State>(source: S): S
/**
 * 从 Source 取得可持续读写和派生的 State。已有 State 原样返回，其他来源通过 {@link createState} 创建节点。
 * 普通函数作为值保留。需要独立的新节点时使用 {@link createState}。
 * @example
 * const label = state(props.label)
 * state(label) === label // 再次转换仍是同一节点
 */
export function state<S>(source: S): State<Val<S>>
/** 提供 defaultValue 时创建独立节点，完成值为 null／undefined 时回退；函数默认值仅在需要时执行。 */
export function state<S, const DefaultValue>(
  source: S,
  options: { defaultValue: DefaultValue },
): State<Exclude<Val<S>, null | undefined> | Val<ResultValue<DefaultValue>>>
export function state<S extends State>(source: S, options: { defaultValue?: never }): S
export function state<S>(source: S, options: { defaultValue?: never }): State<Val<S>>
export function state(source: unknown, options?: { defaultValue?: unknown }): State {
  if (options && 'defaultValue' in options)
    return createState(() => val(source, options.defaultValue))
  if (isState(source)) return source
  return createState(isFunction(source) ? () => source : source)
}

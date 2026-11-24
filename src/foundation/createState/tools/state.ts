/**
 * 来源的 State 转换工具。
 *
 * 复用已有 State，支持默认值。
 *
 * 用于跟随来源；独立创建可控节点用 createState。
 */
import { isFunction, type ResultValue } from '@edsolater/fnkit'
import { untrack } from 'solid-js'
import { val, type Val } from '../read'
import { createState, type ComputeValue } from './createState'
import { isState } from '../core'
import type { StateCore } from '../core'
import type { State } from '../state-proxy'

/** 来源转换后的值类型，函数返回的函数仍作为数据。 */
type StateValue<S> = S extends StateCore ? Val<S> : S extends (...args: never[]) => infer Value ? Val<Value> : Val<S>

/** 补默认值后的完成值类型。 */
type Defaulted<S, D> = Exclude<Val<S>, null | undefined> | Val<ResultValue<D>>

/**
 * 复用已有 State，保留身份、插件与属性代理。
 * 对象可用 data.label，数组可用 items[0] 和 items.length；字符串长度用 val(text).length。
 */
export function state<S extends StateCore>(input: S): S

/**
 * 从来源的本次完成值按需计算，后续更新继续使用同一来源节点。
 * 用户函数不额外登记依赖；函数来源自身保持惰性。
 */
export function state<S, T>(input: S, sideEffect: (value: ComputeValue<S>) => T): State<Val<T>>

/**
 * 补全 null／undefined，函数默认值按需执行。
 */
export function state<S, const D>(input: S, options: { defaultValue: D }): State<Defaulted<StateValue<S>, D>>

/**
 * 将来源转为 State，函数按需计算并跟随依赖。
 * 函数值用 state(() => handler) 交付。
 */
export function state<V>(input: () => V, options?: { defaultValue?: never }): State<Val<V>>

/**
 * 根据实际来源解析完成值，支持普通值与函数混合的输入。
 */
export function state<S>(input: S): State<StateValue<S>>

/**
 * 无转换配置时复用已有 State。
 */
export function state<S extends StateCore>(input: S, options: { defaultValue?: never }): S

/**
 * 将来源转为 State。
 */
export function state<S>(input: S, options: { defaultValue?: never }): State<StateValue<S>>

/**
 * 将来源转为 State，按需执行第二项函数或补默认值。
 */
export function state(input: unknown, sideEffectOrOptions?: { defaultValue?: unknown } | ((value: any) => unknown)): StateCore {
  /** 来源对应的 State。 */
  const node = untrack(() => isState(input)) ? (input as StateCore) : createState(input)

  if (isFunction(sideEffectOrOptions)) return createState(node, sideEffectOrOptions)

  /** 显式配置默认值时才添加空值补全。 */
  const hasDefaultValue = sideEffectOrOptions && 'defaultValue' in sideEffectOrOptions

  /** 来源为空时才取得默认值，函数默认值按需计算。 */
  if (hasDefaultValue) {
    return createState(() => {
      /** 当前来源的完成值。 */
      const value = val(node)
      if (value != null) return value

      /** 空值分支选中的默认来源，可以是值，也可以是按需计算的函数。 */
      const defaultValue = sideEffectOrOptions.defaultValue
      return isFunction(defaultValue) ? createState(defaultValue) : defaultValue
    })
  }

  return node
}

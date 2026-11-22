/**
 * 来源的 State 转换工具。
 *
 * 复用已有 State，支持映射和默认值。
 *
 * 用于跟随来源；独立创建可控节点用 createState。
 */
import { isFunction, type ResultValue } from '@edsolater/fnkit'
import { untrack } from 'solid-js'
import type { Val } from '../read'
import { createState } from './createState'
import { isState } from '../core'
import type { State } from '../core'

/** 来源转换后的值类型，函数返回的函数仍作为数据。 */
type StateValue<S> = S extends State
  ? Val<S>
  : S extends (...args: never[]) => infer Value
    ? Val<Value>
    : Val<S>

/** 完成值的映射函数。 */
type StateMap<S, U> = (value: StateValue<S>) => U

/** 补默认值后的完成值类型。 */
type Defaulted<S, D> = Exclude<Val<S>, null | undefined> | Val<ResultValue<D>>

/**
 * 复用已有 State，保留身份与插件。
 */
export function state<S extends State>(input: S): S

/**
 * 将来源转为 State，函数按需计算并跟随依赖。
 * 函数值用 state(() => handler) 交付。
 */
export function state<S>(input: S): State<StateValue<S>>

/**
 * 将转换编排进 sideEffect，跟踪来源及转换中的读取。
 */
export function state<S, U>(input: S, mapper: StateMap<S, U>): State<Val<U>>

/**
 * 按增强配置组织转换，转换中的读取会成为依赖。
 */
export function state<S, U>(input: S, options: { map: StateMap<S, U>; defaultValue?: never }): State<Val<U>>

/**
 * 转换后为 null／undefined 补默认值，依赖按实际读取建立。
 */
export function state<S, U, const D>(input: S, options: { map: StateMap<S, U>; defaultValue: D }): State<Defaulted<U, D>>

/**
 * 补全 null／undefined，函数默认值按需执行。
 */
export function state<S, const D>(input: S, options: { defaultValue: D; map?: never }): State<Defaulted<StateValue<S>, D>>

/**
 * 无转换配置时复用已有 State。
 */
export function state<S extends State>(input: S, options: { map?: never; defaultValue?: never }): S

/**
 * 将来源转为 State。
 */
export function state<S>(input: S, options: { map?: never; defaultValue?: never }): State<StateValue<S>>

/**
 * 将来源转为 State，应用映射与默认值。
 */
export function state(
  input: unknown,
  optionsOrMap?: ((value: any) => unknown) | { map?: (value: any) => unknown; defaultValue?: unknown },
): State {
  /** 本次转换的映射与默认值配置。 */
  const options = typeof optionsOrMap === 'function' ? { map: optionsOrMap } : optionsOrMap

  /** 来源对应的 State。 */
  let node = untrack(() => isState(input))
    ? input as State
    : createState(input)

  /** 映射结果持续跟随上游。 */
  if (options?.map) node = createState(node, { map: options.map })

  /** 显式配置默认值时才添加空值补全。 */
  const hasDefaultValue = options && 'defaultValue' in options

  /** 来源为空时才取得默认值，函数默认值按需计算。 */
  if (hasDefaultValue)
    return createState(node, {
      /**
       * 为 null／undefined 补默认值。
       */
      map: value => {
        if (value != null) return value

        /** 空值分支选中的默认来源，可以是值，也可以是按需计算的函数。 */
        const defaultValue = options.defaultValue

        return isFunction(defaultValue) ? createState(defaultValue) : defaultValue
      },
    })

  return node
}

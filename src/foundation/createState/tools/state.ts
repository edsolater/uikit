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
import { createState } from './createState'
import { isState } from './isState'
import type { State } from '../state'

/** 已有 State 保留来源身份；函数来源只求值一层，返回的函数仍是数据。 */
type StateValue<S> = S extends State
  ? Val<S>
  : S extends (...args: never[]) => infer Value
    ? Val<Value>
    : Val<S>

/** 状态转换函数，接收输入的完成值并返回下一份待读取结果。 */
type StateMap<S, U> = (value: StateValue<S>) => U

/** 给结果补默认值后的完成值类型，包含默认来源可能交付的结果。 */
type Defaulted<S, D> = Exclude<Val<S>, null | undefined> | Val<ResultValue<D>>

/**
 * 取得 State。已有节点原样返回，保留身份、插件和类型。
 */
export function state<S extends State>(input: S): S

/**
 * 将输入转换成 State。函数输入以零参数按需调用并跟随实际读取的依赖。
 * 函数值用 state(() => handler) 交付。
 */
export function state<S>(input: S): State<StateValue<S>>

/**
 * 映射输入的完成值。函数参数是 map 的简写，映射返回的来源会持续跟随。
 */
export function state<S, U>(input: S, mapper: StateMap<S, U>): State<Val<U>>

/**
 * 使用 options 提供映射函数，持续读取映射结果。
 */
export function state<S, U>(input: S, options: { map: StateMap<S, U>; defaultValue?: never }): State<Val<U>>

/**
 * 为映射后的完成值补默认值。完成值为 null 或 undefined 时才取得默认值。
 */
export function state<S, U, const D>(input: S, options: { map: StateMap<S, U>; defaultValue: D }): State<Defaulted<U, D>>

/**
 * 为输入的完成值补默认值。函数默认值在选中时按需执行。
 */
export function state<S, const D>(input: S, options: { defaultValue: D; map?: never }): State<Defaulted<StateValue<S>, D>>

/**
 * 未配置映射或默认值时，复用输入的 State。
 */
export function state<S extends State>(input: S, options: { map?: never; defaultValue?: never }): S

/**
 * 未配置额外转换时，将输入接入 State 的读取路径。
 */
export function state<S>(input: S, options: { map?: never; defaultValue?: never }): State<StateValue<S>>

/**
 * 取得输入对应的 State，并依次应用调用方指定的映射和默认值。
 */
export function state(
  input: unknown,
  optionsOrMap?: ((value: any) => unknown) | { map?: (value: any) => unknown; defaultValue?: unknown },
): State {
  /** 统一后的映射和默认值配置，两种调用写法都经过同一处理链。 */
  const options = typeof optionsOrMap === 'function' ? { map: optionsOrMap } : optionsOrMap

  /** 输入对应的状态节点，配置映射时替换为跟随该输入的映射节点。 */
  let node = untrack(() => isState(input))
    ? input as State
    : createState(input)

  // 映射节点接住明确的上游，首次读取前的来源更新也能接管它；底层在 untrack 中执行 mapper。
  if (options?.map) node = createState(node, { map: options.map })

  // 默认值读取映射的完成结果，避免等待恢复时重跑 mapper。
  // 普通默认来源由核心直接读取；函数默认值拥有自己的计算依赖，仅在缺省分支选中时创建节点。
  if (options && 'defaultValue' in options)
    return createState(node, {
      /**
       * 取得用于填补空值的来源，其他完成值按原样返回。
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

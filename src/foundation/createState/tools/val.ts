/**
 * 来源完成值的读取入口。
 *
 * 读取普通值、State 或 Promise 的当前完成值。
 *
 * 供业务消费 State 与 Promise 来源。
 */
import {
  isExist,
  isObjectLike,
  callableObjectSymbol,
  hasProperty,
  isFunction,
  type Primitive,
} from '@edsolater/fnkit'
import { isPromiseLike, readPromise } from '../promise-like'
import type { Source } from '../source'
import { isState, type StateCore } from '../core'
import { getStateProxyCore } from '../state-proxy-cache'

/** 来源的完成值类型。 */
export type Val<S> =
  S extends StateCore<infer InnerS>
    ? Val<InnerS>
    : S extends PromiseLike<infer InnerS>
      ? Val<Awaited<InnerS>>
      : S

/** 默认值递归取得结果，遇到 State 或异步对象后交由 val 读取。 */
type DefaultResult<T> = 0 extends 1 & T ? T
  : T extends StateCore | { [callableObjectSymbol]: true } & Promise<unknown> ? T
  : T extends { result: infer R } ? DefaultResult<R>
  : T extends { [callableObjectSymbol]: true } ? T
  : T extends (...args: never[]) => infer R ? DefaultResult<R> : T

/**
 * 继续求出默认工厂和 result 容器的结果。遇到 State 时只取完成值，保留业务函数。
 */
function readDefault(value: unknown) {
  /** 容器方法需要以所属对象作为接收者。 */
  let receiver: unknown

  while (!isState(value)) {
    if (hasProperty(value, 'result')) {
      receiver = value
      value = value.result
    } else if (isFunction(value)) {
      value = Reflect.apply(value, receiver, [])
      receiver = undefined
    } else break
  }
  return val(value)
}

/**
 * 读取来源的当前完成值，并参与响应式追踪。
 * 尚未就绪或失败时传播原生等待或错误；默认值只补全 null／undefined。
 * 函数默认值在选中时执行。Promise 来源应保持稳定。
 * 调用 val 会在当前位置强制读取来源。在传递过程中调用，会让惰性计算提前求值。
 * 接收方能消费 Source 时，直接传递或组合来源，包括对象 State 的字段。
 * 最终需要实际值做运算、判断或写入原生 DOM 时，使用 val 取得当前完成值。
 * 无需为省略一次 val 新建只负责读取来源的函数或 State。
 *
 * @example
 * const disabled = createState(false)
 * <Button disabled={disabled}>提交</Button> // 继续传递动态来源。
 * element.disabled = val(disabled) // 将当前值写入原生 DOM 属性。
 */
export function val<S extends Primitive>(input: S): S

/**
 * 读取 State 当前值，参与响应式追踪。
 */
export function val<V>(input: StateCore<V>): Val<StateCore<V>>

/**
 * 读取 PromiseLike 的完成值，未就绪和失败由 Solid 传播。
 */
export function val<R>(input: PromiseLike<R>): Val<PromiseLike<R>>

/**
 * 读取已知完成值类型的 Source。
 */
export function val<V>(input: Source<V>): Awaited<V>

/**
 * 读取来源的完成值。
 */
export function val<S>(input: S): Val<S>

/**
 * 读取完成值，仅在它为 null 或 undefined 时读取默认值。
 */
export function val<S, const DefaultValue>(
  input: S,
  defaultValue: DefaultValue,
): Exclude<Val<S>, null | undefined> | Val<DefaultResult<DefaultValue>>

/**
 * 读取完成值，为 null／undefined 补默认值。
 */
export function val(input: any, defaultValue?: any) {
  // input 在每一轮代表尚待解包的来源，循环结束时才是完成值。
  while (isObjectLike(input)) {
    /** 插件的 getter 和读方法可能通过 this 访问公开 State，直读 Core 时两者仍应看到同一代理。 */
    const core = getStateProxyCore(input)
    if (core) input = Reflect.apply(Reflect.get(core, '_read', input), input, [])
    else if (isState(input)) input = input._read()
    else if (isPromiseLike(input)) input = readPromise(input)
    else break
  }

  /** 只有显式提供默认值，且完成值为空时才补全。 */
  const shouldUseDefaultValue = !isExist(input) && arguments.length > 1

  return shouldUseDefaultValue
    ? readDefault(defaultValue)
    : input
}

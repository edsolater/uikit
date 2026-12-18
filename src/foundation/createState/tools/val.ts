/**
 * 读取普通值、State 或 Promise 当前可用的值。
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
import { getStateCore, isState, type StateCore } from '../core'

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
 * 递归读取默认值。遇到函数就调用，遇到带 result 的对象就继续读 result。
 * @param value - 提供默认值或计算方式
 * @returns 默认值（State 里的函数原样返回）
 * @example
 * readDefault({ result: () => 5 }) // 5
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
 * 在需要运算或判断时读取当前值，并跟踪依赖。接收方支持 Source 时可直接传入，避免提前求值。
 * 重复读取同一请求时，传同一个 Promise。未就绪时抛出等待信号，失败时抛出原错误。
 * @param input - 要读取的来源
 * @param defaultValue - 提供默认值，仅在 null 或 undefined 时读取
 * @returns 当前值或默认值
 * @example
 * const price = createState(5)
 * val(price) * 2 // 10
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

// 读取当前值，仅为空值时读取默认来源
export function val(input: any, defaultValue?: any) {
  // input 在每一轮代表尚待解包的来源，循环结束时才是完成值。
  while (isObjectLike(input)) {
    /** 插件的 getter 和读方法可能通过 this 访问公开 State，直读 Core 时两者仍应看到同一代理。 */
    const core = getStateCore(input)
    if (core) input = Reflect.apply(Reflect.get(core, '_read', input), input, [])
    else if (isState(input)) input = input._read()
    else if (isPromiseLike(input)) input = readPromise(input)
    else break
  }

  const shouldUseDefaultValue = !isExist(input) && arguments.length > 1

  return shouldUseDefaultValue
    ? readDefault(defaultValue)
    : input
}

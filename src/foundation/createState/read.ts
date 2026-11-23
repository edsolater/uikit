/**
 * 来源的读取与切片工具。
 *
 * val 读取当前完成值，slice 等待当次选定的结果。
 *
 * 供业务消费 State 与 Promise 来源。
 */
import {
  isExist,
  isObjectLike,
  result,
  type ResultValue,
  type Primitive,
} from '@edsolater/fnkit'
import { isPromiseLike, readPromise } from './promise-like'
import type { Source } from './source'
import { isState } from './core'
import type { StateCore } from './core'

/** 来源的完成值类型。 */
export type Val<S> =
  S extends StateCore<infer InnerS>
    ? Val<InnerS>
    : S extends PromiseLike<infer InnerS>
      ? Val<Awaited<InnerS>>
      : S

/**
 * 读取来源的当前完成值，并参与响应式追踪。
 * 尚未就绪或失败时传播原生等待或错误；默认值只补全 null／undefined。
 * 函数默认值在选中时执行。Promise 来源应保持稳定。
 * 继续传递动态输入时保留 Source，在消费处使用 val。
 *
 * @example
 * const visible = createState(true)
 * Button({ visible }) // 继续传递动态来源。
 * element.hidden = !val(visible) // 消费当前值。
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
): Exclude<Val<S>, null | undefined> | Val<ResultValue<DefaultValue>>

/**
 * 读取完成值，为 null／undefined 补默认值。
 */
export function val(input: any, defaultValue?: any) {
  // input 在每一轮代表尚待解包的来源，循环结束时才是完成值。
  while (isObjectLike(input)) {
    if (isState(input)) input = input._read()
    else if (isPromiseLike(input)) input = readPromise(input)
    else break
  }

  /** 只有显式提供默认值，且完成值为空时才补全。 */
  const shouldUseDefaultValue = !isExist(input) && arguments.length > 1

  return shouldUseDefaultValue
    ? val(result(defaultValue))
    : input
}

/**
 * 固定 State 当下的工作，首次 then 或 await 时才消费。
 */
export function slice<T>(node: StateCore<T>): Promise<T> {
  return node._slice()
}

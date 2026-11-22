/**
 * Source 的最终读取边界：递归读取 State 与 PromiseLike，普通值原样返回。
 * State 直接读取；Promise 通过原生异步读取入口按来源身份复用完成值。
 */
import {
  isExist,
  result,
  type ResultValue,
  type Primitive,
} from '@edsolater/fnkit'
import { isPromiseLike, readPromise } from './promise-like'
import type { Source } from './source'
import { isState } from './tools/isState'
import type { State } from './state'

/** 解除 PromiseLike 与 State 包装后得到的最终读取值。 */
export type Val<S> =
  S extends State<infer InnerS>
    ? Val<InnerS>
    : S extends PromiseLike<infer InnerS>
      ? Val<Awaited<InnerS>>
      : S

/**
 * 读取来源的当前完成值；在响应式计算中调用时跟踪相应依赖。
 * 继续传递动态输入时保留 Source，不把 val 的当前结果当成来源。
 *
 * 等待与失败由 Solid 传播；defaultValue 只用于完成后的 null/undefined。
 * 函数默认值仅在选中时求值，其结果仍按同一读取协议处理。
 *
 * Promise 来源应保持稳定；不要在每次响应式读取时现场创建新 Promise。
 * 需要持续异步计算时，使用 createState 的计算来源或 state。
 *
 * @example 组件中使用
 * const visible = createState(true)
 * const label = 'Submit'
 *
 * val(visible) // true
 * val(label)   // 'Submit'
 *
 * element.hidden = !val(visible) // 最终消费：允许
 *
 * const className = state(visible, v => v ? 'visible' : 'hidden')
 * element.className = val(className) // 最终消费：允许
 *
 * // bad: 提前解包后继续传递，会丢失动态性
 * const fixedVisible = val(visible)
 * Button({ visible: fixedVisible })
 *
 * // good: 继续传递动态来源
 * Button({ visible })
 */
export function val<S extends Primitive>(input: S): S

/**
 * 读取 State 的当前完成值，并在响应式计算中跟踪依赖。
 */
export function val<V>(input: State<V>): Val<State<V>>

/**
 * 读取 PromiseLike 的完成值，未就绪和失败由 Solid 传播。
 */
export function val<R>(input: PromiseLike<R>): Val<PromiseLike<R>>

/**
 * 这是常用 Source<V> 正向契约的便捷重载，不代表 Source 可以被可靠反推。
 * 极少数完全不透明的泛型 S 可能无法得到完美推断，但不应因此把复杂度扩散到所有业务类型。
 */
export function val<V>(input: Source<V>): Awaited<V>

/**
 * 按完整输入类型推断最终值，递归解除 State 和 PromiseLike 包装。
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
 * 沿来源逐层读取，最后决定是否使用调用方提供的默认值。
 */
export function val(input: any, defaultValue?: any) {
  // input 在每一轮代表尚待解包的来源，循环结束时才是完成值。
  while (true) {
    if (isState(input)) input = input._read()
    else if (isPromiseLike(input)) input = readPromise(input)
    else break
  }

  return !isExist(input) && arguments.length > 1
    ? val(result(defaultValue))
    : input
}

/**
 * 取得 State 本次读取范围的完整结果，切片归属由 State 自身维护。
 */
export function slice<T>(node: State<T>): Promise<T> {
  return node._slice()
}

/**
 * 可传递的值来源类型。
 *
 * 为组件、hook 与 options 约束输入。
 *
 * 用 val 取值。
 */
import type { MayArray } from '@edsolater/fnkit'

/**
 * 普通值、State 或 Promise。可以直接传下去，需要值时再用 val 读。
 * V 是完成值。State 的 then 回调收到 V，异步来源也可能返回 State。
 * 从实际输入推断结果时使用 Val<S>，避免用 Source<infer V> 反推。
 */
export type Source<V> = V | PromiseLike<V | PromiseLike<V>>

/**
 * 接受单个来源或来源列表，每项都可保持动态。
 * 已包含最外层 Source，无需再包一层。
 */
export type MayArraySource<V> = Source<MayArray<Source<V> | undefined>>

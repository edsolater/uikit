/**
 * 可传递的值来源类型。
 *
 * 为组件、hook 与 options 约束输入。
 *
 * 消费来源时通过 val 读取。
 */
import type { MayArray } from '@edsolater/fnkit'
import type { StateCore } from './core'

/**
 * 可继续传递的值、State 或 Promise 来源，消费时用 val 读取。
 * V 表示完成值，异步等待不要求额外加入 undefined。
 * 从实际输入推断结果时使用 Val<S>，避免用 Source<infer V> 反推。
 */
export type Source<V> = V | StateCore<V> | PromiseLike<V | StateCore<V>>

/**
 * 接受单个来源或来源列表，每项都可保持动态。
 * 已包含最外层 Source，无需再包一层。
 */
export type MayArraySource<V> = Source<MayArray<Source<V> | undefined>>

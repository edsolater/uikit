/**
 * State 节点之间的最小协议。
 * 识别节点、取得固定范围与监听来源更新，不持有业务值或执行进度。
 */
import { hasProperty, isTrue, type Subscription } from '@edsolater/fnkit'
import { untrack } from 'solid-js'
import type { State } from './state'
import type { StateRange } from './state-range'

export const stateBrand = Symbol('State')
export const stateCore = Symbol('StateCore')

/**
 * 相邻 State 只借用范围入口和来源通知，不取得彼此的核心实现。
 */
export type StateNode = {
  capture(): StateRange | undefined
  watch(callback: () => void): Subscription
}

/**
 * 识别 State 本体，身份探测不消费代理字段，也不登记来源依赖。
 */
export function isState(value: unknown): value is State {
  return untrack(() => hasProperty(value, stateBrand, isTrue))
}

/**
 * 取得节点公开给相邻 State 的最小连接能力。
 */
export function stateNode(node: State): StateNode {
  return (node as State & { [stateCore]: StateNode })[stateCore]
}

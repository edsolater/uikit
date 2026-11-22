/**
 * State 的默认值快捷入口。
 *
 * 复用 State 的默认值规则，让调用方直接表达补默认值的意图。
 */
import { state } from './state'

/**
 * 为来源的完成值提供默认值，返回持续跟随来源的 State。
 * 这是 state(input, { defaultValue }) 的快捷写法，只有 null／undefined 才选用默认值。
 * 函数默认值按需执行，异步等待与失败沿用 state 的行为。
 */
export function withDefault<S, const D>(input: S, defaultValue: D) {
  return state(input, { defaultValue })
}

/**
 * State 的默认值快捷入口。
 *
 * 复用 State 的默认值规则，让调用方直接表达补默认值的意图。
 */
import { state } from './state'

/**
 * 为来源补默认值，返回持续跟随它的 State。
 * 仅补全 null／undefined，函数默认值按需执行。
 */
export function withDefault<S, const D>(input: S, defaultValue: D) {
  return state(input, { defaultValue })
}

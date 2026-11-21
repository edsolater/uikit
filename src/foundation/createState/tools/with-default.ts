import { state } from './state'

/**
 * 为来源的完成值提供默认值，返回持续跟随来源的 State。
 * 这是 state(source, { defaultValue }) 的快捷写法，只有 null／undefined 才选用默认值。
 * 函数默认值按需执行，异步等待与失败沿用 state 的行为。
 */
export function withDefault<S, const D>(source: S, defaultValue: D) {
  return state(source, { defaultValue })
}

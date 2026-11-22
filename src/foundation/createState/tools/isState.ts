import { State } from '../state'

/**
 * 判断输入是否为 State 类的实例。识别时不读取实例的当前值。
 */
export function isState(value: unknown): value is State {
  return value instanceof State
}

/**
 * 重复读取同一个 State 时使用的内部索引。
 *
 * 多个组件反复调用 val(title) 时，从同一个 title 节点直接找到负责读取它的 Core。
 *
 * 已登记节点的后续读取可省去 State 判型和经代理查找读方法的开销。
 */
import type { StateCore } from './core'

/** 即使索引始终存在，业务代码和作用域都释放的节点也应能被回收。 */
let cores: WeakMap<object, StateCore> | undefined

/**
 * 登记公开 State 对应的 Core，供 val 后续取值时直接查找。
 * 代理在首次读取属性时调用，让创建后从未使用的节点省去登记成本。
 */
export function registerStateProxy(proxy: StateCore, core: StateCore): void {
  cores ??= new WeakMap()
  cores.set(proxy, core)
}

/**
 * 返回已登记 State 对应的 Core，未找到时返回 undefined。
 * 首次读取的 State 和其他来源都可能没有记录，仍由 val 按来源类型读取。
 */
export function getStateProxyCore(input: object): StateCore | undefined {
  return cores?.get(input)
}

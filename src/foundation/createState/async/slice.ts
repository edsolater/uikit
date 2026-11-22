import { resolve, runWithOwner } from 'solid-js'
import type { State } from '../state'
import { captureWork, queueOf } from '../state-consumption'
/**
 * 片段始终返回 Promise，固定调用当下已提交的工作并等待全部待办完成。
 * 同步部分值不代表片段完成，后续写入不进入原工作，旧片段不接管当前观察。
 * 原生 resolve 管理等待与拒绝，短期消费作用域释放不取消等待；成功步骤与 val 共用结果。
 */
export function slice<T>(node: State<T>): Promise<T> {
  const reader = queueOf(node)
  const request = captureWork(reader)
  return runWithOwner(null, () => resolve(request)) as Promise<T>
}

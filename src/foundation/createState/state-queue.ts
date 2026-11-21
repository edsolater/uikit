/**
 * State 的待办队列算法。
 *
 * 原地消费相对步骤，共享前缀仍使用原数组；成功后把已完成部分缩为一个来源。
 *
 * 使用显式遍历栈处理共享前缀，连续写入不会递归调用，也不会重复执行已完成的步骤。
 */
type Step = (source: unknown) => unknown
/**
 * 首项是当前来源，后续项是相对步骤或共享前缀队列。
 * 共享前缀只出现在第二项，消费后由它的完成值替换；数组数据仍只位于首项。
 */
export interface Queue extends Array<unknown> {
  0: unknown
  1?: Queue | Step
}

/**
 * 顺序消费待办，一步成功后才原地移除；失败时保留尚未完成的步骤。
 * 前缀与引用它的后继队列共用完成结果。单项队列直接读取，不分配遍历栈。
 */
export function collapse(queue: Queue): unknown {
  if (queue.length === 1) return queue[0]
  const parents: Queue[] = []
  let current = queue
  while (true) {
    if (current.length === 1) {
      if (!parents.length) return current[0]
      const value = current[0]
      current = parents.pop()!
      current.splice(0, 2, value)
    } else if (Array.isArray(current[1])) {
      parents.push(current)
      current = current[1] as Queue
    } else {
      const next = (current[1] as (source: unknown) => unknown)(current[0])
      current.splice(0, 2, next)
    }
  }
}

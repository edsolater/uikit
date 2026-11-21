/** 第一项是当前来源，其余项是等待消费的相对步骤。 */
export type Queue = [unknown, ...Array<(source: unknown) => unknown>]

/** 一步成功后才移除该步骤。剩一项时，这个来源就是可复用的结果。 */
export function collapse(queue: Queue): unknown {
  while (queue.length > 1) {
    const next = (queue[1] as (source: unknown) => unknown)(queue[0])
    queue.splice(0, 2, next)
  }
  return queue[0]
}

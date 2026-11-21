export type Queue = {
  source?: unknown
  previous?: Queue | (() => Queue)
  step?: (source: unknown) => unknown
}

/** 按顺序消费待办，把每一步的完成结果留在共享节点上。 */
export function collapse(queue: Queue): unknown {
  if (!queue.step) return queue.source
  let node = queue
  const pending: Queue[] = []
  while (node.step) {
    pending.push(node)
    if (!node.previous) break
    if (typeof node.previous === 'function') node.previous = node.previous()
    node = node.previous
  }
  let source = node.source
  while (pending.length) {
    const step = pending.pop()!
    source = step.step!(source)
    step.source = source
    step.previous = undefined
    step.step = undefined
  }
  return source
}

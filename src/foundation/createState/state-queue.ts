/**
 * State 的完成值与待办推进算法。
 *
 * 为每次请求维护已知完成值、原始来源和剩余待办，顺序推进成功步骤并清空已完成的工作。
 *
 * 共享前缀使用同一份请求进度，使后继读取复用成功结果，旧片段也能继续完成自己的请求。
 */

export type SourceTask = {
  source: unknown
  /** State 来源首次消费时绑定所选工作；普通值和 Promise 不需要此读端。 */
  read?: () => unknown
}
/**
 * 取得任务来源的完成值。队列只负责推进顺序，State 核心可注入严格来源读取。
 * 用户更新函数自身的 val 调用不经过这个入口，仍是同步的当前值读取。
 */

export type SourceReader = (task: SourceTask) => unknown

/**
 * 一次请求的当前进度。完成值独立于待办，原始来源用于保留声明实体。
 * State 使用当前请求，已取得的片段继续持有它当时选中的请求。
 */
export type StateWork = {
  /** 最近成功取得的完成值，待办挂起期间保留。 */
  value: unknown
  /** 标识是否已经取得完成值，已知的 undefined 也算完成值。 */
  hasValue: boolean
  /** 最近产出的原始来源，用于声明查询保留 State、PromiseLike 和函数数据等实体。 */
  source: unknown
  /** 尚未完成的工作。一步成功后移除，全部完成时为空。 */
  pending: PendingTask[]
}

/**
 * 一项待办只描述一种工作，共享前缀、相对计算或来源读取。
 * 函数成功返回来源后改记为来源任务，等待期间复用它，不重放已成功的函数。
 */
export type PendingTask =
  | { prefix: StateWork }
  | { run: (previous: unknown) => unknown }
  | SourceTask

/**
 * 严格推进请求，全部待办完成后返回完成值。
 * 相对更新使用前项的真实完成值，挂起时保留待办并继续传播等待。
 * 成功前缀已经取得的值同步交给后继，后继仍须等待前缀完成后才能执行相对更新。
 * sourceReader 只决定来源实体如何完成，不改变更新函数的执行与成功步骤移除规则。
 */
export function advanceWork(work: StateWork, sourceReader: SourceReader): unknown {
  return progressWork(work, false, sourceReader)
}

/**
 * 按顺序取得请求最终产出的原始来源，保留来源实体。
 * 前置步骤仍须完成，终端来源直接交付，使声明查询可以取得尚未就绪的 State 或 PromiseLike。
 * 必须完成的前置来源使用同一 sourceReader，终端实体本身不解包。
 */
export function sourceWork(work: StateWork, sourceReader: SourceReader): unknown {
  return progressWork(work, true, sourceReader)
}

/**
 * 推进请求及共享前缀，按本次读取目标决定终端来源是否展开。
 * 成功步骤移出待办，等待或失败前已经取得的完成值保留在请求中并传递给后继。
 */
function progressWork(work: StateWork, sourceOnly: boolean, sourceReader: SourceReader): unknown {
  if (!work.pending.length) return sourceOnly ? work.source : work.value
  const parents: Array<{ work: StateWork; sourceOnly: boolean }> = []
  let current = work
  let raw = sourceOnly
  try {
    while (true) {
      if (!current.pending.length) {
        if (!parents.length) return raw ? current.source : current.value
        const parent = parents.pop()!
        parent.work.value = current.value
        parent.work.hasValue = current.hasValue
        parent.work.source = current.source
        parent.work.pending.shift()
        current = parent.work
        raw = parent.sourceOnly
        continue
      }
      const task = current.pending[0]
      if ('prefix' in task) {
        parents.push({ work: current, sourceOnly: raw })
        raw = raw && current.pending.length === 1
        current = task.prefix
        continue
      }
      if ('run' in task) {
        const source = task.run(current.value)
        current.source = source
        current.pending[0] = { source }
        continue
      }
      current.source = task.source
      if (raw && current.pending.length === 1) return current.source
      const value = sourceReader(task)
      current.value = value
      current.hasValue = true
      current.pending.shift()
    }
  } finally {
    for (const parent of parents) {
      parent.work.source = current.source
      if (current.hasValue) {
        parent.work.value = current.value
        parent.work.hasValue = true
      }
    }
  }
}

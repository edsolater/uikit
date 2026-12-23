/** 以本次规则快照关联扫描与提交。只读编译不执行提交动作。 */
import { getOrInsert } from '@edsolater/fnkit'
import type { JSSContentNode } from './compiler/contracts'
import type { Rules } from './rule'
import type { TokenStyleValue } from './token/scope'

export interface InlineFields {
  names: ReadonlyMap<unknown, string>
  values: Record<string, TokenStyleValue>
}

interface StyleCommit {
  apply(): void
  clear(): void
}

type Prepare = (nodes: JSSContentNode[], document: Document, fields?: InlineFields) => StyleCommit
const pending = new WeakMap<Rules, Set<Prepare>>()

/** 只有挂载和实例材料会消费该快照上的任务。 */
export function onStyleCommit(root: Rules, prepare: Prepare) {
  getOrInsert(pending, root, () => new Set<Prepare>()).add(prepare)
}

/** 在写入样式表前校验并准备本次使用的能力，成功提交后再交接旧来源。 */
export function prepareCommit(root: Rules, nodes: JSSContentNode[], document: Document, fields?: InlineFields) {
  const tasks = Array.from(pending.get(root) ?? [], prepare => prepare(nodes, document, fields))
  return (release?: () => void) => {
    for (const task of tasks) task.apply()
    release?.()
    if (tasks.length) return () => {
      for (const task of tasks) task.clear()
    }
  }
}

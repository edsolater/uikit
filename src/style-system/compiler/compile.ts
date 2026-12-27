/** 每次编译隔离规则容器，保留声明对象身份，统一控制提交准备与 CSS 输出的顺序。 */
import { assert } from '@edsolater/fnkit'
import type { Rules } from '../rule'
import type { JSSContentNode } from './contracts'
import { rulesToStyleNodes } from './rules-to-style-nodes'
import { styleNodesToContentNodes } from './style-nodes-to-content-nodes/compilation'
import { contentNodesToCSSString } from './content-nodes-to-css-string'

/**
 * 只生成 CSS，不准备页面提交。
 * @param sourceRules - 本次编译的规则，不登记到全局
 * @returns 完整的 CSS 文本
 */
export function compileRules(sourceRules: Rules): string {
  return contentNodesToCSSString(compileRuleNodes(sourceRules).nodes)
}

/**
 * 用同一次编译生成 CSS 和待执行的提交动作。
 * @param sourceRules - 本次使用的规则
 * @param prepare - 在输出前同步准备提交，可读取声明的最终值，不能提前写入宿主
 * @returns CSS 与准备好的提交动作，输出失败时不交付
 */
export function compileForCommit<T>(
  sourceRules: Rules,
  prepare: (snapshot: Rules, nodes: JSSContentNode[]) => T,
) {
  const { nodes, snapshot } = compileRuleNodes(sourceRules)
  const commit = prepare(snapshot, nodes)
  return { css: contentNodesToCSSString(nodes), commit }
}

/**
 * 隔离扫描回调对规则容器的改写。
 * @param sourceRules - 本次编译的原始规则
 * @returns 有序的输出声明和本次扫描使用的同一份快照
 */
function compileRuleNodes(sourceRules: Rules) {
  const styleNodes = rulesToStyleNodes(sourceRules)
  const snapshot = snapshotRules(sourceRules)
  return { nodes: styleNodesToContentNodes(styleNodes, snapshot), snapshot }
}

/**
 * 只复制规则容器和路径数组；业务对象保留身份，循环嵌套明确拒绝。
 * @param source - 要保存的规则树
 * @param visiting - 当前递归路径上的容器
 * @returns 可独立修改容器的规则快照
 * @example
 * snapshotRules(source, visiting) // 副本保留业务对象引用
 */
function snapshotRules(source: Rules, visiting = new Set<Rules>()): Rules {
  assert(!visiting.has(source), 'Rules 内容存在递归引用，无法生成 CSS。')
  visiting.add(source)
  try {
    return source.map(
      // 只递归复制嵌套规则，声明中的对象沿用原引用。
      ([path, key, content]) => [
        path?.slice(),
        key,
        Array.isArray(content) ? snapshotRules(content, visiting) : content,
      ],
    )
  } finally {
    visiting.delete(source)
  }
}

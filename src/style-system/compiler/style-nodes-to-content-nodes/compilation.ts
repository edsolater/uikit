/**
 * JSS 样式节点的内容编译流程。
 *
 * 逐波推进节点、资源与连接，交付可输出的内容节点。
 *
 * 让可改写的声明完成全部内容行为后再进入 CSS 输出。
 */
import { assert } from '@edsolater/fnkit'
import type { Rules } from '../../rule'
import { createASTController, ASTSession } from '../ast-controller'
import { ResourceCompilation } from './resource-compilation'
import { compactShorthands, Join } from './join'
import { NodeCompilation } from './node-compilation'
import type { JSSStyleNode, JSSContentNode } from '../contracts'
import { TokenCompilation } from '../../token/compilation'

/**
 * 逐波编译可改写队列；接入按需资源并稳定连接后交付有序内容节点。
 */
export function styleNodesToContentNodes(
  styleNodes: JSSStyleNode[],
  sourceRules: Rules,
): JSSContentNode[] {
  const session = new ASTSession(styleNodes)
  const controller = createASTController(session)
  const resources = new ResourceCompilation(session)
  const tokens = new TokenCompilation(controller)
  const nodes = new NodeCompilation(
    session,
    controller,
    sourceRules,
    resources,
    tokens,
  )
  const join = new Join(session, node => nodes.compiledContents(node))
  for (let wave = 0; ; wave++) {
    assert(wave <= 10_000, 'AST 编译波超过上限 10000，Content 仍未完成。')
    nodes.visit(wave)
    resources.publish()
    if (!nodes.settle()) continue
    if (tokens.settle()) continue
    if (session.updateSettlement()) continue
    if (join.update()) continue
    return compactShorthands(nodes.outputs(node => join.isOutput(node)))
  }
}

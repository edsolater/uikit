import { expect, test } from 'vitest'
import type { JSSContent } from '../../content'
import { compileRules } from '../../css-root'
import type { JSSKeyObject } from '../../key-definition'
import type { Rules } from '../../rule'
import { ASTSession } from '../ast-controller'
import { rulesToStyleNodes } from '../rules-to-style-nodes'
import { ResourceCompilation } from './resource-compilation'

test('退出资源的真实释放回调改变存活规则后，不再发布已撤销的待发布资源', () => {
  /** 真实节点账本负责触发资源退出的清理回调。 */
  const session = new ASTSession(rulesToStyleNodes([[['.Consumer'], 'width', 1]]))
  /** 资源的共同消费者。 */
  const owner = session.nodes[0]
  /** 真实资源账本同时拥有已发布与待发布规则。 */
  const resources = new ResourceCompilation(session)
  /** 准备退出的内容先交付真实节点。 */
  const old: JSSContent = { onFirstScan: () => [[['.RemovedResource'], 'height', 2]] }
  /** 内容首次扫描所需的源地址。 */
  const context = { root: [], conditionPath: owner.conditionPath }
  resources.activate(old, context, owner)
  resources.updateConsumer(owner, 'content', new Set([old]), true)
  resources.publish()

  /** 新内容尚未发布的规则，可以被退出回调同步撤销。 */
  const pending: Rules = [[['.WithdrawnResource'], 'opacity', 0.5]]
  /** 消费关系仍保留，但其按需规则将在释放旧节点时变化。 */
  const retained: JSSContent = { onFirstScan: () => pending }
  resources.activate(retained, context, owner)
  session.onRemove(session.nodes[1], () => { pending.length = 0 })

  resources.updateConsumer(owner, 'content', new Set([retained]), true)
  resources.publish()
  expect(pending).toEqual([])
  expect(session.nodes).toEqual([owner])
})

test.each([false, true])(
  '消费内容更换后旧资源仅在最后一个消费者退出时撤销，共享=%s',
  shared => {
    const old: JSSContent = {
      toCSSString: () => '1px',
      onFirstScan: () => [[['.OldResource'], 'opacity', 0.5]],
    }
    const next: JSSContent = {
      toCSSString: () => '2px',
      onFirstScan: () => [[['.NewResource'], 'opacity', 0.8]],
    }
    let changed = false
    const rules: Rules = [[['.Consumer'], 'width', old]]
    if (shared) rules.push([['.SharedConsumer'], 'height', old])
    rules.push([
      [],
      undefined,
      {
        onCompile(_context, ast) {
          ast.addSettlementCheck(() => {
            if (changed) return false
            changed = true
            ast.search({ key: 'width' })[0].content = next
            return true
          })
        },
      },
    ])

    const css = compileRules(rules)
    expect(css).toContain('width: 2px;')
    expect(css).toContain('.NewResource')
    expect(css.includes('.OldResource')).toBe(shared)
    if (shared) expect(css).toContain('height: 1px;')
  },
)

test('同一声明的Key仍消费资源时，更换Content保留Key需要的资源', () => {
  const source: JSSKeyObject & JSSContent = {
    toCSSString: () => 'width',
    onCompile() {},
    onFirstScan: () => [[['.KeyResource'], 'opacity', 0.5]],
  }
  let changed = false
  const css = compileRules([
    [['.Consumer'], source, source],
    [
      [],
      undefined,
      {
        onCompile(_context, ast) {
          ast.addSettlementCheck(() => {
            if (changed) return false
            changed = true
            ast.search({ key: source })[0].content = '2px'
            return true
          })
        },
      },
    ],
  ])
  expect(css).toContain('width: 2px;')
  expect(css).toContain('.KeyResource')
})

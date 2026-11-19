/**
 * CSS 内容节点队列顺序的流程测试。
 *
 * 验证编译结果到最终 CSS 文本的顺序与惰性读取。
 *
 * 防止输出阶段改写已确定的声明位置。
 */
import { expect, test, vi } from 'vitest'
import { condition } from '../condition'
import { contentNodesToCSSString } from '../compiler/content-nodes-to-css-string'
import { rulesToStyleNodes } from '../compiler/rules-to-style-nodes'
import { styleNodesToContentNodes } from '../compiler/style-nodes-to-content-nodes/compilation'
import { createJSSContent } from '../content'
import { compileRules } from '../css-root'
import { omit, rules, type Rules } from '../rule'
import { registeredRules } from '../rule-registry'
import { token } from '../token'

test('显式省略不建立样式节点，同一属性的其他声明正常输出', () => {
  const offset = registeredRules.length
  const spacing = token('4px', { name: 'omitted-space' })
  const handle = rules('.A', [
    [spacing, omit],
    {
      padding: [
        [undefined, undefined, '8px'],
        [undefined, undefined, omit],
      ],
    },
  ])
  try {
    const source = registeredRules.slice(offset)
    expect(rulesToStyleNodes(source)).toHaveLength(1)
    expect(compileRules(source)).toBe('.A {\npadding: 8px;\n}')
  } finally {
    handle.remove()
  }
})

test('解析完成仍保留内容对象，到最终输出才读取 CSS 文本', () => {
  const output = vi.fn(() => 'red')
  const content = createJSSContent(output)
  const sourceRules: Rules = [[[condition('.A')], 'color', content]]
  const nodes = styleNodesToContentNodes(
    rulesToStyleNodes(sourceRules),
    sourceRules,
  )

  expect(nodes[0].content).toBe(content)
  expect(output).not.toHaveBeenCalled()
  expect(contentNodesToCSSString(nodes)).toBe('.A {\ncolor: red;\n}')
  expect(output).toHaveBeenCalledOnce()
})

test('跨地址交错的节点不为合并地址而重排', () => {
  const compiledContents = new WeakMap<
    object,
    import('../compiler/contracts').ContentCompilationRecord
  >()
  const css = contentNodesToCSSString([
    {
      conditionPath: [condition('.A')],
      key: '--a',
      content: '1',
      compiledContents,
    },
    {
      conditionPath: [condition('.B')],
      key: 'color',
      content: 'red',
      compiledContents,
    },
    {
      conditionPath: [condition('.A')],
      key: '--b',
      content: '2',
      compiledContents,
    },
  ])

  expect(css).toBe(
    [
      '.A {',
      '--a: 1;',
      '}',
      '.B {',
      'color: red;',
      '}',
      '.A {',
      '--b: 2;',
      '}',
    ].join('\n'),
  )
})

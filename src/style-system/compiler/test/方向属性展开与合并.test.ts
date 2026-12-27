/** 验证归并前的长属性顺序及最终简写。 */
import { expect, test } from 'vitest'
import { condition } from '../../condition'
import { propertyName } from '../../key'
import { $padding, $paddingBlock, $paddingInline } from '../../key-registry'
import { joinTokens } from '../../pieces/token-factory/list'
import { compileRules } from '../compile'
import { rulesToStyleNodes } from '../rules-to-style-nodes'

test.each([
  ['inset-inline', ['inset-inline-start', 'inset-inline-end'], ['auto', '-2px']],
  ['scroll-margin-block', ['scroll-margin-block-start', 'scroll-margin-block-end'], ['-3px', '7px']],
  ['scroll-padding-inline', ['scroll-padding-inline-start', 'scroll-padding-inline-end'], ['auto', '5%']],
  ['gap', ['row-gap', 'column-gap'], ['normal', '2rem']],
  ['overflow', ['overflow-x', 'overflow-y'], ['hidden', 'auto']],
  ['overscroll-behavior', ['overscroll-behavior-x', 'overscroll-behavior-y'], ['contain', 'none']],
  ['border-width', ['border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width'], ['thin', '2px', 'thin', '2px']],
])('注册的 %s 使用自己的长属性顺序展开和合并', (keyName, sides, values) => {
  const scope = [condition('.DirectionalKey')]
  const source: Parameters<typeof compileRules>[0] = [[scope, keyName, joinTokens(values, 'in-sequence')]]
  expect(rulesToStyleNodes(source).map(node => [propertyName(node.key!), node.content]))
    .toEqual(sides.map((side, index) => [side, values[index]]))
  expect(compileRules(source)).toBe(`.DirectionalKey {\n${keyName}: ${values.slice(0, 2).join(' ')};\n}`)
})

test('物理与逻辑 Key 在归并前展开方向，omit 只跳过对应项', () => {
  const scope = [condition('.Example')]
  const nodes = rulesToStyleNodes([
    [scope, $padding, joinTokens(['8px', '24px'], 'in-sequence')],
    [scope, $padding, joinTokens(['omit', '24px'], 'in-sequence')],
    [scope, $paddingBlock, joinTokens(['omit', '24px'], 'in-sequence')],
    [scope, $paddingInline, 'omit'],
  ])
  expect(nodes.map(node => [propertyName(node.key!), node.content])).toEqual([
    ['padding-top', '8px'],
    ['padding-right', '24px'],
    ['padding-bottom', '8px'],
    ['padding-left', '24px'],
    ['padding-right', '24px'],
    ['padding-left', '24px'],
    ['padding-block-end', '24px'],
  ])
})

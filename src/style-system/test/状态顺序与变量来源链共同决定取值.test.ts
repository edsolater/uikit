/** 可调用内容遵守自身输出协议，不因状态缺项而重复执行。 */
import { stateCondition } from '../state-condition'
import { token } from '../token'
import { expect, test, vi } from 'vitest'

import { condition } from '../condition'
import { compileCSS, compileRules } from '../css-root'
import { rulesToStyleNodes } from '../compiler/rules-to-style-nodes'
import { createJSSContent, type JSSContent } from '../content'
import { key } from '../key-definition'
import { propertyName } from '../key'
import { declare } from '../operations/declare'
import { omit, rule, rules } from '../rule'
import { joinTokens } from '../pieces/token-factory/list'
import { $padding, $paddingBlock, $paddingInline } from '../key-registry'

const compositionA = stateCondition('&:where([data-a])')

test('公开规则保留 margin 的负数、auto 与逐项省略', () => {
  const handle = rules('.ShorthandMargin', {
    margin: joinTokens(['-8px', 'auto'], 'in-sequence'),
    'margin-inline': joinTokens([omit, 'auto'], 'in-sequence'),
  })
  try {
    expect(compileCSS()).toContain(
      '.ShorthandMargin {\nmargin: -8px auto;\nmargin-inline-end: auto;\n}',
    )
  } finally {
    handle.remove()
  }
})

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

test('单值 min-height 在正常状态输出，plain 时让出完整声明', () => {
  const scope = [condition('.Example')]
  const height = token('48px', {
    name: 'layout-height',
    state: [[stateCondition('&[data-plain]'), omit]],
  })

  expect(compileRules([[scope, 'min-height', height]])).toBe(
    '.Example {\n--layout-height: 48px;\n&:where(:not(&[data-plain])) {\nmin-height: var(--layout-height);\n}\n}',
  )
})

test('按需发布同址变量后沿用原有的物理状态分支', () => {
  const scope = [condition('.Example')]
  const height = token('48px', {
    name: 'layout-height',
    state: [[stateCondition('&[data-plain]'), omit]],
  })
  const resource: JSSContent = {
    onFirstScan: () => [[scope, ...declare(height, '90px')]],
  }
  const css = compileRules([[scope, 'min-height', height], [scope, undefined, resource]])
  expect(css.match(/min-height: /g)).toHaveLength(1)
  expect(css).toContain('--layout-height: 90px;')
  expect(css).not.toContain('--layout-height: 48px;')
  expect(css).toContain('&:where(:not(&[data-plain])) {\nmin-height: var(--layout-height);\n}')
})

test('通过 rule.replace 重编译后只输出新的声明值', () => {
  const height = token('48px', {
    name: 'replace-layout-height',
    state: [[stateCondition('&[data-plain]'), omit]],
  })
  const statement = rule('.ReplaceExample', 'min-height', height)
  try {
    expect(compileCSS()).toContain('min-height: var(--replace-layout-height);')
    statement.replace('36px')
    const css = compileCSS()
    expect(css).toContain('.ReplaceExample {\nmin-height: 36px;\n}')
    expect(css).not.toContain('--replace-layout-height')
  } finally {
    statement.remove()
  }
})

test('Token 的同主体 omit 只限制引用它的方向，后代继续继承', () => {
  const subject = '.Example'
  const spacing = token('8px', {
    name: 'layout-space',
    address: subject,
    state: [[stateCondition('&[data-plain]'), omit]],
  })
  const css = compileRules([
    [[subject], $padding, joinTokens([spacing, '20px'], 'in-sequence')],
    [[subject], 'margin', createJSSContent(() => '7px', [spacing])],
    [[subject, '.Child'], 'padding', spacing],
  ])
  expect(css).toContain('--layout-space: 8px;')
  expect(css).toContain('&:where(:not(&[data-plain])) {\npadding-top: var(--layout-space);\n}')
  expect(css).toContain('&:where(:not(&[data-plain])) {\npadding-bottom: var(--layout-space);\n}')
  expect(css).toContain('}\npadding-right: 20px;')
  expect(css).toContain('}\npadding-left: 20px;')
  expect(css).toContain('.Child {\npadding: var(--layout-space);\n}')
  expect(css).toContain('padding-left: 20px;\nmargin: 7px;')
  expect(() =>
    token('10px', { state: [[stateCondition('@media (width > 1px)'), omit]] }),
  ).toThrow('Token 的 omit 状态必须使用同一主体的选择器。')
})

test('物理与逻辑 Key 在归并前展开方向，omit 只跳过对应项', () => {
  const scope = [condition('.Example')]
  const nodes = rulesToStyleNodes([
    [scope, $padding, joinTokens(['8px', '24px'], 'in-sequence')],
    [scope, $padding, joinTokens([omit, '24px'], 'in-sequence')],
    [scope, $paddingBlock, joinTokens([omit, '24px'], 'in-sequence')],
    [scope, $paddingInline, omit],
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

test('其他格式器只登记资源依赖时照常输出', () => {
  const scope = [condition('.Example')]
  const spacing = token('8px', {
    name: 'layout-space',
    state: [[stateCondition('&[data-plain]'), omit]],
  })
  const format = vi.fn(() => '7px')
  const css = compileRules([
    [scope, 'padding-inline', '24px'],
    [scope, 'line-height', createJSSContent(format, [spacing])],
  ])

  expect(css).toBe(
    '.Example {\npadding-inline: 24px;\n--layout-space: 8px;\nline-height: 7px;\n}',
  )
  expect(format).toHaveBeenCalledOnce()
})

test.each([
  { label: '直接项', padding: joinTokens([omit, '24px'], 'in-sequence'), result: 'padding-right: 24px;\npadding-left: 24px;' },
  { label: '嵌套项', padding: joinTokens([joinTokens([omit, '8px'], 'in-sequence'), '24px'], 'in-sequence'), result: 'padding-right: 8px;\npadding-bottom: 24px;\npadding-left: 8px;' },
])('值序列中的显式 omit 保留其他方向（$label）', ({ padding, result }) => {
  const scope = [condition('.Example')]
  const css = compileRules([
    [scope, $padding, padding],
    [scope, 'padding-inline', '24px'],
  ])
  expect(css).toBe(`.Example {\n${result}\npadding-inline: 24px;\n}`)
})

test('同址连续四边或逻辑两端收齐后才生成缩写', () => {
  const scope = [condition('.Example')]
  const css = compileRules([
    [scope, 'padding-top', '8px'],
    [scope, 'padding-right', '24px'],
    [scope, 'padding-bottom', '8px'],
    [scope, 'padding-left', '24px'],
    [scope, 'padding-block-start', '8px'],
    [scope, 'padding-block-end', '24px'],
  ])
  expect(css).toBe('.Example {\npadding: 8px 24px;\npadding-block: 8px 24px;\n}')
})

test('原生缩写、其他条件与中间声明阻止跨序压缩', () => {
  const scope = [condition('.Example')]
  const css = compileRules([
    [scope, 'padding-top', '8px'],
    [scope, 'padding-right', '24px'],
    [scope, 'padding', 'var(--inset)'],
    [scope, 'padding-bottom', '8px'],
    [scope, 'padding-left', '24px'],
    [scope, 'padding-block-start', '8px'],
    [[...scope, condition('&[data-plain]')], 'padding-block-end', '24px'],
  ])
  expect(css).toBe('.Example {\npadding-top: 8px;\npadding-right: 24px;\npadding: var(--inset);\npadding-bottom: 8px;\npadding-left: 24px;\npadding-block-start: 8px;\n&[data-plain] {\npadding-block-end: 24px;\n}\n}')
})

test.each(['var(--inset)', '8px 24px', 'inherit'])(
  '单个完整 CSS 文本 %s 保留为原生 padding 值',
  value => {
    const css = compileRules([[[condition('.Example')], $padding, joinTokens([value], 'in-sequence')]])
    expect(css).toBe(`.Example {\npadding: ${value};\n}`)
  },
)

test.each([{ other: [] }, { other: ['3px'] }])('具名 Token 保留浏览器解析完整 padding 的职责（追加 $other）', ({ other }) => {
  const scope = [condition('.Example')]
  const inset = token('8px 24px', { name: 'complete-inset' })
  const css = compileRules([[scope, $padding, joinTokens([inset, ...other], 'in-sequence')]])
  expect(css).toBe(`.Example {\n--complete-inset: 8px 24px;\npadding: ${['var(--complete-inset)', ...other].join(' ')};\n}`)
})

test.each([false, true])('展开的 padding 与独立 left 按声明顺序层叠（独立项在前：%s）', leftFirst => {
  const scope = [condition('.Example')]
  const inset = [scope, $padding, joinTokens(['8px', '24px'], 'in-sequence')] as const
  const left = [scope, 'padding-left', '5px'] as const
  const css = compileRules(leftFirst ? [[...left], [...inset]] : [[...inset], [...left]])
  expect(css).toBe(leftFirst
    ? '.Example {\npadding-left: 5px;\npadding: 8px 24px;\n}'
    : '.Example {\npadding: 8px 24px;\npadding-left: 5px;\n}',
  )
})

test('留白仍按显式等级归并，有明确 join 时沿用其规则', () => {
  const scope = [condition('.Example')]
  const weakLeft = { ...key('padding-left'), priority: 1 }
  const joinRight = key('padding-right', { join: () => '15px' })
  const css = compileRules([
    [scope, $padding, joinTokens(['8px', '24px'], 'in-sequence')],
    [scope, weakLeft, '5px'],
    [scope, joinRight, '7px'],
  ])
  expect(css).toContain('padding-left: 24px;')
  expect(css).toContain('padding-right: 15px;')
  expect(css).not.toContain('padding-left: 5px;')
})

test('同址普通 padding 在另一条 padding 的 omit 状态下保留', () => {
  const scope = [condition('@layer uikit'), condition('.Example')]
  const spacing = token('10px', {
    name: 'layout-space',
    state: [[stateCondition('&[data-plain]'), omit]],
  })
  const css = compileRules([
    [scope, $padding, '13px'],
    [scope, $padding, spacing],
  ])
  expect(css).toContain('.Example {\npadding: 13px;')
  expect(css).toContain(
    '&:where(:not(&[data-plain])) {\npadding: var(--layout-space);\n}',
  )
})

test('普通声明与状态值中的 undefined 均省略输出', () => {
  const scope = [condition('.Example')]
  const optional = token('10px', {
    name: 'optional-size',
    state: [[compositionA, undefined]],
  })
  const css = compileRules([
    [scope, 'min-height', optional],
    [scope, 'min-width', undefined],
  ])
  expect(css).toBe(
    '.Example {\n--optional-size: 10px;\nmin-height: var(--optional-size);\n}',
  )
})

test('生产器返回的可调用协议内容不会在状态缺项时再次调用', () => {
  const content = Object.assign(
    vi.fn(() => 'wrong'),
    { toCSSString: () => '10px' },
  )
  const size = token(() => content, {
    name: 'callable-default-size',
    state: [[compositionA, '20px']],
  })
  const css = compileRules([[[condition('.Example')], 'width', size]])
  expect(css).toContain('--callable-default-size: 10px;')
  expect(content).not.toHaveBeenCalled()
})

/** 可调用内容遵守自身输出协议，不因状态缺项而重复执行。 */
import { stateCondition } from '../state-condition'
import { token, conditionToken } from '../token'
import { atom } from '../atom'
import { expect, test, vi } from 'vitest'

import { condition } from '../condition'
import { compileCSS, compileRules } from '../css-root'
import { createJSSContent, type JSSValue } from '../content'
import { directionalKey, key } from '../key-definition'
import { declare } from '../operations/declare'
import { rule, rules } from '../rule'
import { joinTokens } from '../pieces/token-factory/list'
import { $padding } from '../key-registry'

const isA = conditionToken(stateCondition('&:where([data-a])'), 'optionalA')
const plain = conditionToken(stateCondition('&[data-plain]'), 'layoutPlain')

test('显式省略 Token 声明时，保留同址的独立定义', () => {
  const value = token('8px', 'explicit-space')
  const handle = rules('.ExplicitSpace', [
    declare(value, '12px'),
    declare(value, 'omit'),
    ['width', value],
  ])
  try {
    const css = compileCSS()
    expect(css).toContain('--explicit-space: 12px;')
    expect(css).not.toContain('--explicit-space: omit;')
  } finally {
    handle.remove()
  }
})

test('公开规则保留 margin 的负数、auto 与逐项省略', () => {
  const handle = rules('.ShorthandMargin', {
    margin: joinTokens(['-8px', 'auto'], 'in-sequence'),
    'margin-inline': joinTokens(['omit', 'auto'], 'in-sequence'),
  })
  try {
    expect(compileCSS()).toContain(
      '.ShorthandMargin {\nmargin: -8px auto;\nmargin-inline-end: auto;\n}',
    )
  } finally {
    handle.remove()
  }
})

test('单值 min-height 在正常状态输出，plain 时让出完整声明', () => {
  const scope = [condition('.Example')]
  const height = token('48px', {
    name: 'layout-height',
  })

  const css = compileRules([[scope, 'min-height', plain('revert-rule', height)]])
  expect(css).toContain('--layout-height: 48px;')
  expect(css).toContain('min-height: if(style(--layoutPlain: 1): revert-rule; else: var(--layout-height));')
})

test('按需发布同址变量后，属性仍按环境决定是否让位', () => {
  const scope = [condition('.Example')]
  const height = token('48px', {
    name: 'resource-layout-height',
  })
  const resource: JSSValue = {
    onFirstScan: () => [[scope, ...declare(height, '90px')]],
  }
  const css = compileRules([[scope, 'min-height', plain('revert-rule', height)], [scope, undefined, resource]])
  expect(css.match(/min-height: /g)).toHaveLength(1)
  expect(css).toContain('--resource-layout-height: 90px;')
  expect(css).not.toContain('--resource-layout-height: 48px;')
  expect(css).toContain('min-height: if(style(--layoutPlain: 1): revert-rule; else: var(--resource-layout-height));')
})

test('通过 rule.replace 重编译后只输出新的声明值', () => {
  const height = token('48px', {
    name: 'replace-layout-height',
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

test('在属性位置让出块方向间距，行内方向与后代继续使用原值', () => {
  const subject = '.Example'
  const spacing = token('8px', {
    name: 'layout-space',
    address: subject,
  })
  const css = compileRules([
    [[subject], 'padding-block', plain('revert-rule', spacing)],
    [[subject], 'padding-inline', '20px'],
    [[subject], 'margin', createJSSContent(() => '7px', [spacing])],
    [[subject, '.Child'], 'padding', spacing],
  ])
  expect(css).toContain('--layout-space: 8px;')
  expect(css).toContain('padding-block: if(style(--layoutPlain: 1): revert-rule; else: var(--layout-space));')
  expect(css).toContain('padding-inline: 20px;')
  expect(css).toContain('.Child {\npadding: var(--layout-space);\n}')
  expect(css).toContain('margin: 7px;')
  const media = conditionToken(stateCondition('@media (width > 1px)'), 'layoutMedia')
  expect(compileRules([[[subject], 'width', media('revert-rule', spacing)]]))
    .toContain('width: if(style(--layoutMedia: 1): revert-rule; else: var(--layout-space));')
})

test('其他格式器只登记资源依赖时照常输出', () => {
  const scope = [condition('.Example')]
  const spacing = token('8px', {
    name: 'format-layout-space',
  })
  const format = vi.fn(() => '7px')
  const css = compileRules([
    [scope, 'padding-inline', '24px'],
    [scope, 'line-height', createJSSContent(format, [spacing])],
  ])

  expect(css).toBe(
    '.Example {\npadding-inline: 24px;\n--format-layout-space: 8px;\nline-height: 7px;\n}',
  )
  expect(format).toHaveBeenCalledOnce()
})

test.each([
  { label: '直接项', padding: joinTokens(['omit', '24px'], 'in-sequence'), result: 'padding-right: 24px;\npadding-left: 24px;' },
  { label: '嵌套项', padding: joinTokens([joinTokens(['omit', '8px'], 'in-sequence'), '24px'], 'in-sequence'), result: 'padding-right: 8px;\npadding-bottom: 24px;\npadding-left: 8px;' },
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

const inset = token('8px 24px', { name: 'complete-inset' })
test.each([{ other: [] }, { other: ['3px'] }])('具名 Token 保留浏览器解析完整 padding 的职责（追加 $other）', ({ other }) => {
  const scope = [condition('.Example')]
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

test('同址显式让位使用独立规则保留原 padding', () => {
  const scope = [condition('@layer uikit'), condition('.Example')]
  const spacing = token('10px', {
    name: 'same-address-space',
  })
  const css = compileRules([
    [scope, $padding, '13px'],
    [[...scope, condition('&:not([data-plain])')], $padding, spacing],
  ])
  expect(css).toContain('.Example {\npadding: 13px;')
  expect(css).toContain(
    '&:not([data-plain]) {\n--same-address-space: 10px;\npadding: var(--same-address-space);\n}',
  )
})

test('普通声明与状态值中的 undefined 均省略输出', () => {
  const scope = [condition('.Example')]
  const optional = token('10px', {
    name: 'optional-size',
    state: { [isA]: undefined },
  })
  const css = compileRules([
    [scope, 'min-height', optional],
    [scope, 'min-width', undefined],
  ])
  expect(css).toBe(
    '.Example {\n--optional-size: 10px;\nmin-height: var(--optional-size);\n}',
  )
})

test('状态在定义时组合，各处共享基础生产器，重编译重新读取', () => {
  const read = vi.fn(() => '10px')
  const narrow = vi.fn(() => '0px')
  const size = token(read, {
    name: 'dynamic-space',
    address: '.Example',
    state: { [plain]: narrow, hover: '12px' },
  })
  expect(narrow).toHaveBeenCalledOnce()
  expect(read).not.toHaveBeenCalled()
  for (const round of [1, 2]) {
    const css = compileRules([
      [['.Example'], $padding, joinTokens([size, '24px'], 'in-sequence')],
      [['.Example'], 'width', size],
      [['.Example .Child'], 'height', size],
    ])
    expect(css).toContain('--dynamic-space: if(style(--hover: 1): 12px; else: if(style(--layoutPlain: 1): 0px; else: 10px));')
    expect(css).toContain('padding: var(--dynamic-space) 24px;')
    expect(css).toContain('width: var(--dynamic-space);')
    expect(css).toContain('height: var(--dynamic-space);')
    expect(narrow).toHaveBeenCalledOnce()
    expect(read).toHaveBeenCalledTimes(round)
  }
})

test.each([undefined, '10px 14px'])('同址状态回调返回 %s 时保留完整间距', value => {
  const hover = vi.fn(() => value)
  const inset = token('8px 12px', { name: `full-inset-${value === undefined ? 'empty' : 'full'}`, state: { hover } })
  const css = compileRules([[['.Example'], $padding, joinTokens([inset, '24px'], 'in-sequence')]])
  expect(css).toContain(`padding: var(--${inset.name}) 24px;`)
  expect(css).not.toContain('padding-top:')
  expect(hover).toHaveBeenCalledOnce()
  expect(css).toContain(value === undefined ? ': 8px 12px;' : ': 10px 14px; else: 8px 12px)')
})

test('远端变量的状态回调不会拆开本地完整间距', () => {
  const inset = token('8px 12px', {
    name: 'remote-inset',
    address: ':root',
    state: { [plain]: () => '0px' },
  })
  const css = compileRules([[['.Example'], $padding, joinTokens([inset, '24px'], 'in-sequence')]])
  expect(css).toContain('padding: var(--remote-inset) 24px;')
  expect(css).not.toContain('padding-top:')
})

test('未拆分的延迟间距序列跳过省略项，保留完整多值，每次只读取一次', () => {
  const read = vi.fn(() => 'omit')
  const declarations: import('../rule').Rules = [
    [['.Example'], $padding, joinTokens([read, '24px'], 'in-sequence')],
  ]
  expect(compileRules(declarations)).toBe('.Example {\npadding: 24px;\n}')
  expect(read).toHaveBeenCalledTimes(1)
  read.mockReturnValue('8px 12px')
  expect(compileRules(declarations)).toBe('.Example {\npadding: 8px 12px 24px;\n}')
  expect(read).toHaveBeenCalledTimes(2)
})

test('省略相邻方向时，两个长属性共享生产器，另一条声明独立求值', () => {
  const read = vi.fn(() => '8px')
  const pair = joinTokens([read, 'omit'], 'in-sequence')
  const css = compileRules([[['.Example'], $padding, pair], [['.Other'], $padding, pair]])
  expect(css.match(/padding-top: 8px;/g)).toHaveLength(2)
  expect(css.match(/padding-bottom: 8px;/g)).toHaveLength(2)
  expect(read).toHaveBeenCalledTimes(2)
})

test('自定义缩写的延迟项与 Atom 默认值沿用同一声明的求值结果', () => {
  const pair = directionalKey('sample', [
    key('sample-a'), key('sample-b'), key('sample-c'), key('sample-d'),
  ], () => false)
  const first = token('8px', { name: 'first', state: { [plain]: () => '0px' } })
  let count = 0
  const read = () => `${++count}px`
  const value = joinTokens([first, read, atom(read)], 'in-sequence')
  const css = compileRules([[['.Example'], pair, value]])
  expect(css).toContain('sample: var(--first) 1px 1px;')
  expect(count).toBe(1)
})

test('长属性共用一个 Atom 的求值结果，每次编译重新取值', () => {
  const read = vi.fn(() => '8px')
  const wide = vi.fn(() => '12px')
  const size = atom(read, { hover: () => wide })
  const declarations: import('../rule').Rules = [
    [['.Example'], $padding, joinTokens([size, 'omit'], 'in-sequence')],
  ]
  for (const round of [1, 2]) {
    const css = compileRules(declarations)
    for (const side of ['top', 'bottom'])
      expect(css).toContain(`padding-${side}: if(style(--hover: 1): 12px; else: 8px);`)
    expect(read).toHaveBeenCalledTimes(round)
    expect(wide).toHaveBeenCalledTimes(round)
  }
})

test('生产器返回的可调用协议内容不会在状态缺项时再次调用', () => {
  const content = Object.assign(
    vi.fn(() => 'wrong'),
    { toCSSString: () => '10px' },
  )
  const size = token(() => content, {
    name: 'callable-default-size',
    state: { [isA]: '20px' },
  })
  const css = compileRules([[[condition('.Example')], 'width', size]])
  expect(css).toContain('--callable-default-size: if(style(--optionalA: 1): 20px; else: 10px);')
  expect(content).not.toHaveBeenCalled()
})

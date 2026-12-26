/** 验证条件值在多轮编译中的求值、状态归一和声明归属。 */
import { expect, test, vi } from 'vitest'
import {
  atom, compileCSS, compileRules, space, multiply, rule, stateCondition, token,
  type JSSValuable, type JSSValue, type Rules,
} from '../index'

test('未知快捷名与非法媒体排除在取得条件或回调结果时报告', () => {
  expect(() => atom(1, { if: 'disabled' })).toThrow(/if/)
  expect(() => atom(1, { when: { hover: 0 } } as never)).toThrow(/when/)
  expect(() => atom(1, { state: { hover: 0 } } as never)).toThrow(/state/)
  expect(() => token(1, { when: { hover: 0 } } as never)).toThrow(/when/)
  expect(() => atom(1, { '&::before': 'omit' })).toThrow(/omit/)
  const pseudo = token(1, { state: { '&::before': () => 'omit' } })
  expect(() => compileRules([[['.Motion'], 'opacity', pseudo]])).toThrow(/omit/)
  expect(() => atom(1, { typo: 0 })).toThrow(/typo/)
  expect(() => atom(1, { reducedMotion: 'omit' })).toThrow(/omit/)
  const deferred = atom(1, { reducedMotion: () => 'omit' })
  expect(() => compileRules([[['.Motion'], 'opacity', deferred]])).toThrow(/omit/)
  expect(() => token(1, { state: { typo: 0 } })).toThrow(/typo/)
})

test('共享表达式在下一编译波返回 Atom，重复编译重新取值且不复制分支', () => {
  let factor = 0.2
  const read = vi.fn(() => atom(factor, { '&.zero': 0 }))
  const delayed: JSSValue = {
    compileWaveIndex: 1,
    onCompile(context, ast) {
      ast.setContent(context, read())
    },
  }
  const rules: Rules = [
    [['.First'], 'opacity', delayed],
    [['.Second'], 'width', multiply('10px', delayed)],
  ]
  for (factor of [0.2, 0.3, 0.2]) {
    const css = compileRules(rules)
    expect(css.match(/opacity\s*:\s*[^;]+/g)?.map(item => Number(item.split(':')[1]))).toEqual([factor, 0])
    expect(css.match(/width\s*:/g)).toHaveLength(2)
  }
  expect(read).toHaveBeenCalledTimes(3)
})

test('替换和重复撤销只移除本来源的状态，最后一个消费者离开才撤销变量', () => {
  const size = token('11px', { name: 'atom-shared-size', address: ':root' })
  const shared = atom('omit', { '&.ready': atom(size, { '&.wide': '22px' }) })
  const a = rule('.AtomFirst', 'width', shared)
  const b = rule('.AtomSecond', 'height', shared)
  try {
    const initial = compileCSS()
    expect(initial.match(/--atom-shared-size:\s*11px/g)).toHaveLength(1)
    expect(initial).toContain('width: 22px')
    expect(initial).toContain('height: 22px')
    a.replace(atom('omit', { '&.new': '33px' }))
    const updated = compileCSS()
    expect(updated).toContain('width: 33px')
    expect(updated).not.toContain('width: 22px')
    expect(updated).not.toContain('width: var(--atom-shared-size)')
    a.remove()
    a.remove()
    const remaining = compileCSS()
    expect(remaining).not.toContain('.AtomFirst')
    expect(remaining).toContain('height: var(--atom-shared-size)')
    expect(remaining).toContain('height: 22px')
    expect(remaining).toContain('--atom-shared-size: 11px')
    b.remove()
    expect(compileCSS()).not.toMatch(/AtomFirst|AtomSecond|--atom-shared-size/)
  } finally {
    a.remove()
    b.remove()
  }
})

test('同一个值在算式内重复使用时，各状态均使用该状态对应的值', () => {
  const shared = atom(2, [[stateCondition('&.large'), 3]])
  const css = compileRules([[['.Repeated'], 'scale', multiply(shared, shared)]])
  expect(css.match(/scale\s*:/g)).toHaveLength(2)
})

test('左右操作数的延迟值按声明求值一次，重新编译时重新读取', () => {
  const size = atom('2px', { '&.wide': '3px' })
  const read = vi.fn(() => 2)
  const declarations: Rules = [
    [['.Box'], 'width', multiply(size, read)],
    [['.Box'], 'height', multiply(read, size)],
  ]
  expect(read).not.toHaveBeenCalled()
  compileRules(declarations)
  expect(read).toHaveBeenCalledTimes(2)
  compileRules(declarations)
  expect(read).toHaveBeenCalledTimes(4)
})

test('同一状态回调分别读取两个 Atom 的基础值，不因其他操作数展开而重复调用', () => {
  const double = vi.fn((base: JSSValuable) => Number(base) * 2)
  const a = atom(2, { '&.a': double })
  const b = atom(3, { '&.b': double })
  compileRules([[['.Box'], 'scale', multiply(a, b)]])
  expect(double.mock.calls.map(([base]) => base).sort()).toEqual([2, 3])
})

test('延迟基础值逐层求值一次，默认声明和状态回调共享结果', () => {
  const read = vi.fn(() => '4px')
  const size = atom(() => read, {
    '&.wide': base => parseFloat(String(base)) * 2 + 'px',
  })
  const css = compileRules([[['.Box'], 'width', size]])
  expect(css).toMatch(/width:\s*4px/)
  expect(css).toMatch(/width:\s*8px/)
  expect(read).toHaveBeenCalledTimes(1)
})

test('普通数据即使含有与 Atom 同名的字段也由 Token 的格式化函数处理', () => {
  const size = token({ kind: 'atom', amount: 9 }, {
    name: 'custom-size',
    toCSSString: value => value.amount + 'px',
  })
  expect(compileRules([[['.Box'], 'width', size]])).toMatch(/--custom-size:\s*9px/)
})

test('整体条件已确定命中固定状态时，不读取未使用的默认值', () => {
  const read = vi.fn(() => '4px')
  const size = atom('omit', { '&.wide': atom(read, { '&.wide': '8px' }) })
  expect(compileRules([[['.Box'], 'width', size]])).toMatch(/width:\s*8px/)
  expect(read).not.toHaveBeenCalled()
})

test('延迟基础值循环引用时终止编译，状态回调不会收到未解析的函数', () => {
  const read = () => read
  const double = vi.fn((base: JSSValuable) => multiply(base, 2))
  const size = atom(read, { hover: double })
  expect(() => compileRules([[['.Box'], 'width', size]])).toThrow(/循环/)
  expect(double).not.toHaveBeenCalled()
})

test('换算与原值在每条声明中共享一次求值，状态回调收到原始倍率', () => {
  const read = vi.fn(() => 0.5)
  const large = vi.fn((base: JSSValuable) => Number(base) * 4)
  const factor = atom(read, { '&.large': large })
  const marginValue = space({ margin: factor })['margin-block'] as JSSValuable
  compileRules([
    [['.Box'], 'width', multiply(factor, marginValue)],
    [['.Box'], 'height', multiply(marginValue, factor)],
  ])
  expect(read).toHaveBeenCalledTimes(2)
  expect(large.mock.calls).toEqual([[0.5], [0.5]])
})

test('两个 Atom 互相依赖时明确失败，解除循环后同一声明可以重新编译', () => {
  let base: JSSValuable
  const first = atom(() => base)
  const second = atom(first)
  base = second
  const declarations: Rules = [[['.Box'], 'width', first]]
  expect(() => compileRules(declarations)).toThrow(/循环/)
  base = '8px'
  expect(compileRules(declarations)).toContain('width: 8px;')
})

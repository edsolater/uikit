/** 验证条件值在多轮编译中的求值、状态归一和声明归属。 */
import { expect, test, vi } from 'vitest'
import {
  atom, compileCSS, compileRules, baseMargin, multiply, rule, token,
  type JSSValuable, type JSSValue, type Rules,
} from '../index'

test('未知名称在构造时报告，不执行无来源的回调或解析选择器', () => {
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const compute = vi.fn(() => 2)
  try {
    const value = atom(1, { typo: compute })
    const variable = token(1, { state: { anotherTypo: compute } })
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('typo'))
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('anotherTypo'))
    expect(compileRules([[['.Motion'], 'opacity', value]])).toContain('opacity: 1;')
    expect(compileRules([[['.Motion'], 'opacity', variable]])).toContain(variable.toCSSString())
    expect(compute).not.toHaveBeenCalled()
  } finally {
    warning.mockRestore()
  }
})

test('共享表达式在下一编译波返回 Atom，重复编译重新取值且不复制分支', () => {
  let factor = 0.2
  const read = vi.fn(() => atom(factor, { active: 0 }))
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
    expect(css).toContain(`opacity: if(style(--active: 1): 0; else: ${factor});`)
    expect(css.match(/width\s*:/g)).toHaveLength(1)
    expect(css.match(/if\(style\(--active: 1\)/g)).toHaveLength(2)
  }
  expect(read).toHaveBeenCalledTimes(3)
})

test('替换和重复撤销只移除本来源的状态，最后一个消费者离开才撤销变量', () => {
  const size = token('11px', { name: 'atom-shared-size', address: ':root' })
  const shared = atom('revert-rule', { active: atom(size, { hover: '22px' }) })
  const a = rule('.AtomFirst', 'width', shared)
  const b = rule('.AtomSecond', 'height', shared)
  try {
    const initial = compileCSS()
    expect(initial.match(/--atom-shared-size:\s*11px/g)).toHaveLength(1)
    expect(initial).toContain('width: if(style(--active: 1): if(style(--hover: 1): 22px')
    expect(initial).toContain('height: if(style(--active: 1): if(style(--hover: 1): 22px')
    a.replace(atom('revert-rule', { focused: '33px' }))
    const updated = compileCSS()
    expect(updated).toContain('width: if(style(--focused: 1): 33px')
    expect(updated).not.toContain('width: if(style(--active: 1): if(style(--hover: 1): 22px')
    expect(updated.match(/var\(--atom-shared-size\)/g)).toHaveLength(1)
    a.remove()
    a.remove()
    const remaining = compileCSS()
    expect(remaining).not.toContain('.AtomFirst')
    expect(remaining).toContain('else: var(--atom-shared-size)')
    expect(remaining).toContain('height: if(style(--active: 1): if(style(--hover: 1): 22px')
    expect(remaining).toContain('--atom-shared-size: 11px')
    b.remove()
    expect(compileCSS()).not.toMatch(/AtomFirst|AtomSecond|--atom-shared-size/)
  } finally {
    a.remove()
    b.remove()
  }
})

test('同一个值在算式内重复使用时，各状态均使用该状态对应的值', () => {
  const shared = atom(2, { large: 3 })
  const css = compileRules([[['.Repeated'], 'scale', multiply(shared, shared)]])
  expect(css.match(/scale\s*:/g)).toHaveLength(1)
  expect(css.match(/if\(style\(--size: large\): 3; else: 2\)/g)).toHaveLength(2)
})

test('左右操作数的延迟值按声明求值一次，重新编译时重新读取', () => {
  const size = atom('2px', { hover: '3px' })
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
  const a = atom(2, { active: double })
  const b = atom(3, { focused: double })
  compileRules([[['.Box'], 'scale', multiply(a, b)]])
  expect(double.mock.calls.map(([base]) => base).sort()).toEqual([2, 3])
})

test('延迟基础值逐层求值一次，默认声明和状态回调共享结果', () => {
  const read = vi.fn(() => '4px')
  const size = atom(() => read, {
    hover: base => multiply(base, 2),
  })
  const css = compileRules([[['.Box'], 'width', size]])
  expect(css).toContain('width: if(style(--hover: 1): calc(4px * 2); else: 4px);')
  expect(read).toHaveBeenCalledTimes(1)
})

test('普通数据即使含有与 Atom 同名的字段也由 Token 的格式化函数处理', () => {
  const size = token({ kind: 'atom', amount: 9 }, {
    name: 'custom-size',
    toCSSString: value => value.amount + 'px',
  })
  expect(compileRules([[['.Box'], 'width', size]])).toMatch(/--custom-size:\s*9px/)
})

test('浏览器选择嵌套条件前，编译只读取一次基础值', () => {
  const read = vi.fn(() => '4px')
  const size = atom('revert-rule', { active: atom(read, { hover: '8px' }) })
  expect(compileRules([[['.Box'], 'width', size]])).toContain('if(style(--active: 1): if(style(--hover: 1): 8px; else: 4px); else: revert-rule)')
  expect(read).toHaveBeenCalledOnce()
})

test('状态回调在定义时读取延迟材料，循环引用在编译时终止', () => {
  const read = () => read
  const double = vi.fn((base: JSSValuable) => multiply(base, 2))
  const size = atom(read, { [token(0)]: double })
  expect(() => compileRules([[['.Box'], 'width', size]])).toThrow(/循环/)
  expect(double).toHaveBeenCalledExactlyOnceWith(read)
})

test('换算与原值在每条声明中共享一次求值，状态回调收到原始生产器', () => {
  const read = vi.fn(() => 0.5)
  const large = vi.fn((base: JSSValuable) => multiply(base, 4))
  const factor = atom(read, { large: large })
  const marginValue = multiply(baseMargin, factor)
  compileRules([
    [['.Box'], 'width', multiply(factor, marginValue)],
    [['.Box'], 'height', multiply(marginValue, factor)],
  ])
  expect(read).toHaveBeenCalledTimes(2)
  expect(large).toHaveBeenCalledExactlyOnceWith(read)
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

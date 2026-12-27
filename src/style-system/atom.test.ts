import { expect, test, vi } from 'vitest'
import { atom } from './atom'
import { compileRules } from './css-root'
import { multiply } from './pieces/functions/calc'
import { stateCondition } from './state-condition'
import { createNewTokenGenerator, token } from './token'

test('计算属性、同名字符串和直接调用引用同一个来源，不留下状态表', () => {
  const border = token('solid', { name: 'sample-border', address: ':root' })
  const state = { [border]: { double: '3px' } }
  expect(state).toEqual({ 'sample-border': { double: '3px' } })
  const width = token('1px', { name: 'sample-width', state })
  const local = atom('1px', state)
  expect('state' in width).toBe(false)
  expect('state' in local).toBe(false)
  const css = compileRules([
    [['.Sample'], 'width', width],
    [['.Sample'], 'height', local],
    [['.Sample'], 'top', atom('1px', { 'sample-border': { double: '3px' } })],
    [['.Sample'], 'left', border({ double: '3px' }, '1px')],
  ])
  expect(css.split('if(style(--sample-border: double): 3px; else: 1px)')).toHaveLength(5)
  expect(css.match(/--sample-border: solid;/g)).toHaveLength(1)
  expect(css).toContain('width: var(--sample-width);')
})

test('匿名和带前缀的 Token 在定义后立即可用作键，0 和省略默认分支各有语义', () => {
  const createSize = createNewTokenGenerator({ prefixName: 'sample' })
  for (const flag of [token(0), createSize(0)]) {
    const name = String(flag)
    expect(name).toBeTruthy()
    const css = compileRules([
      [['.Sample'], 'opacity', atom(1, { [flag]: 0 })],
      [['.Sample'], 'cursor', flag('progress')],
    ])
    expect(css).toContain(`opacity: if(style(--${name}: 1): 0; else: 1);`)
    expect(css).toContain(`cursor: if(style(--${name}: 1): progress);`)
  }
})

test('独立选择直接参与乘法，每条声明只输出一次，保留延迟读取与原始基础值', () => {
  const small = token(0, 'sample-small')
  const busy = token(0, 'sample-busy')
  const read = vi.fn(() => '8px')
  const size = atom(read, { [small]: base => multiply(base, 0.5) })
  const scale = atom(1, { [busy]: 2 })
  expect(read).not.toHaveBeenCalled()
  const css = compileRules([[['.Sample'], 'width', multiply(size, scale)]])
  expect(read).toHaveBeenCalledTimes(1)
  expect(css.match(/width:/g)).toHaveLength(1)
  expect(css).toContain('calc(if(style(--sample-small: 1): calc(8px * 0.5); else: 8px) * if(style(--sample-busy: 1): 2; else: 1))')
})

test('后写条件优先，回调从原始基础值计算，分支中的 Token 保持引用', () => {
  const busy = token(0, 'sample-waiting')
  const disabled = token(0, 'sample-disabled')
  const reduced = token(0.75, 'sample-reduced')
  const value = atom(1, { [busy]: reduced, [disabled]: base => multiply(base, 0.4) })
  const css = compileRules([[['.Sample'], 'opacity', value]])
  expect(css).toContain('if(style(--sample-disabled: 1): calc(1 * 0.4); else: if(style(--sample-waiting: 1): var(--sample-reduced); else: 1))')
})

test('可调用样式内容不作为生产器执行，循环生产器仍终止编译', () => {
  const flag = token(0, 'sample-open')
  const content = Object.assign(vi.fn(() => 'wrong'), { toCSSString: () => '8px' })
  const size = token('4px', { name: 'callback-size', state: { [flag]: () => content } })
  expect(compileRules([[['.Sample'], 'width', size]])).toContain('style(--sample-open: 1): 8px')
  expect(content).not.toHaveBeenCalled()
  const loop = () => loop
  const cyclic = token(1, { state: { [flag]: () => loop } })
  expect(() => compileRules([[['.Sample'], 'opacity', cyclic]])).toThrow(/循环/)
})

test('伪类简写限定当前主体，显式选择器和函数内的逗号保留原意', () => {
  expect(stateCondition(':hover').header).toBe('&:hover')
  expect(stateCondition(':hover, :focus').header).toBe('&:is(:hover, :focus)')
  expect(stateCondition('&:is(:hover, :focus)').header).toBe('&:is(:hover, :focus)')
  expect(stateCondition(':is(.a, .b) &').header).toBe(':is(.a, .b) &')
})

test('数组分支、对象别名与直接调用保留相同结果及资源依赖', () => {
  const appearance = token('outlined', { name: 'sample-appearance', cases: ['bare'] })
  const heat = token(0, { name: 'sample-heat', cases: { cold: '<0.5', hot: '>=0.5', idle: 0 } })
  const resource = token('blue', {
    name: 'sample-blue',
    onFirstScan: () => [[['.Resource'], 'display', 'block']],
  })
  const local = atom('red', { cold: resource })
  const direct = heat({ '<0.5': resource }, 'red')
  const width = token('8px', { name: 'sample-width-case', state: { bare: 0 } })
  expect(local.dependencies).toEqual(direct.dependencies)
  const css = compileRules([
    [['.Sample'], 'color', local],
    [['.Sample'], 'background-color', direct],
    [['.Sample'], 'width', width],
    [['.Sample'], 'height', appearance({ bare: 0 }, '8px')],
    [['.Sample'], 'opacity', atom(1, { hot: 0.5, idle: base => multiply(base, 0.25) })],
    [['.Sample'], 'top', heat({ '<=0.5': '2px', '>0.5': '4px', '0.5': '6px' })],
  ])
  expect(css.split('if(style(--sample-heat < 0.5): var(--sample-blue); else: red)')).toHaveLength(3)
  expect(css.split('if(style(--sample-appearance: bare): 0; else: 8px)')).toHaveLength(3)
  expect(css).toContain('if(style(--sample-heat: 0): calc(1 * 0.25); else: if(style(--sample-heat >= 0.5): 0.5; else: 1))')
  expect(css).toContain('if(style(--sample-heat <= 0.5): 2px; style(--sample-heat > 0.5): 4px; style(--sample-heat: 0.5): 6px)')
  expect(css.match(/\.Resource/g)).toHaveLength(1)
})

test('来源尚未加载时报告缺失的键，定义后重新构造才会引用它', () => {
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    const before = atom(1, { 'sample-late': 0 })
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('sample-late'))
    const source = token(0, 'sample-late')
    const after = atom(1, { 'sample-late': 0 })
    expect(before.dependencies).toEqual([1])
    expect(after.dependencies).toContain(source)
  } finally {
    warning.mockRestore()
  }
})

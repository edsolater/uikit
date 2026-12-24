import { expect, test, vi } from 'vitest'
import { atom } from './atom'
import { appendStateCondition, condition, type Condition, type StateConditionPath } from './condition'
import { compileRules } from './css-root'
import { multiply } from './pieces/functions/calc'
import { stateCondition } from './state-condition'
import { token } from './token'

test('状态条件可作计算属性名，直接传入路径和状态表时保留原对象', () => {
  const isHovered = Object.assign(stateCondition('&:hover'), { label: '悬停' })
  const isReady = stateCondition('&.ready')
  const address: Condition = isHovered
  expect(address.header).toBe('&:hover')
  expect({ [isHovered]: 1, [isReady]: 2 }).toEqual({ '&:hover': 1, '&.ready': 2 })
  const path = appendStateCondition({ targetConditionPath: [], stateConditionPath: [] }, isHovered)
  expect(path.stateConditionPath[0]).toBe(isHovered)
  expect(atom(1, [[isHovered, 2]]).state!.get(isHovered)).toBe(2)
  expect(token(1, { state: new Map([[isHovered, 2]]) }).state!.get(isHovered)).toBe(2)
  if (false) {
    // @ts-expect-error 普通地址不能直接写入主体状态路径。
    const invalid: StateConditionPath = [condition('.Button')]
    void invalid
  }
})

test('业务附加的同名字段不改变 Atom 的来源和取值', () => {
  const size = Object.assign(atom('8px'), { source: 'design', mapValue: 'label' })
  expect(compileRules([[['.Example'], 'width', size]])).toContain('width: 8px;')
})

test('伪类简写限定当前主体，显式选择器和函数内的逗号保留原意', () => {
  expect(stateCondition(':hover').header).toBe('&:hover')
  expect(stateCondition(':hover, :focus').header).toBe('&:is(:hover, :focus)')
  expect(stateCondition('&:is(:hover, :focus)').header).toBe('&:is(:hover, :focus)')
  expect(stateCondition(':is(.a, .b) &').header).toBe(':is(.a, .b) &')
})

test('Atom 和 Token 共用快捷名、计算属性和临时条件，重复选择器原位覆盖', () => {
  const isHovered = stateCondition('&:hover')
  const options = {
    state: { hover: 1, disabled: 2, [isHovered]: 3, '&[data-level="2"]': 4, '@media print': 5 },
  }
  for (const value of [atom(0, options.state), token(0, options)]) {
    expect([...value.state!].map(([state, rule]) => [state.header, rule])).toEqual([
      ['&:hover', 3],
      ['&:is(:disabled, [data-status~="disabled"])', 2],
      ['&[data-level="2"]', 4],
      ['@media print', 5],
    ])
  }
})

test('两种入口的 undefined 与缺键等价，保留原有条件和顺序', () => {
  const source = token(1, { state: { hover: 2 } })
  const state = [{ hover: undefined }, ['hover', undefined], new Map([['hover', undefined]]), { plain: 0 }] as const
  for (const value of [atom(1, [{ hover: 2 }, ...state]), token(source, { state })])
    expect([...value.state!.values()]).toEqual([2, 0])
})

test('按声明识别省略，保留引号文本、变量名与格式化数据', () => {
  const data = token('omit', { name: 'omit', toCSSString: value => '"' + value + '"' })
  const omitted = token('omit', { name: 'missing', state: { hover: '8px' } })
  const css = compileRules([
    [['.omit'], 'content', '"omit"'],
    [['.omit'], 'color', 'omit'],
    [['.omit'], 'font-family', 'undefined'],
    [['.omit'], 'width', data],
    [['.omit'], 'height', omitted],
    [['.omit'], 'opacity', atom(1, { '&[data-label="::before"]': 'omit' })],
  ])
  expect(css).toContain('content: "omit";')
  expect(css).toContain('--omit: "omit";')
  expect(css).toContain('font-family: undefined;')
  expect(css).not.toContain('color:')
  expect(css).not.toContain('--missing: omit;')
  expect(css).toContain('--missing: 8px;')
  expect(css).toContain('[data-label="::before"]')
})

test('同一 Atom 在各声明位置展开，延迟生产器只在消费时执行一次', () => {
  const value = atom('omit', { disabled: atom(0.5, { '&:hover': 0 }) })
  const produce = vi.fn(() => value)
  const css = compileRules([
    [['.A'], 'opacity', value],
    [['.B'], 'opacity', multiply(produce, 2)],
  ])
  expect(produce).toHaveBeenCalledTimes(1)
  expect(css).not.toContain('var(')
  expect(css).toContain('opacity: 0.5;')
  expect(css).toContain('opacity: 0;')
  expect(css).toContain('opacity: calc(0.5 * 2);')
  expect(css).toContain('opacity: calc(0 * 2);')
  expect(css.match(/&:hover/g)).toHaveLength(2)
})

test('生产器返回的省略只在声明与状态位置起效，保留格式化内容中的同名数据', () => {
  const read = vi.fn(() => 'omit')
  const size = token(read, { name: 'lazy-size', state: { hover: '8px', plain: () => read } })
  const css = compileRules([
    [['.Lazy'], 'width', read],
    [['.Lazy'], 'height', atom(read, { hover: '8px' })],
    [['.Lazy'], 'opacity', atom(1, { plain: () => read })],
    [['.Lazy'], 'padding', size],
    [['.Lazy'], 'content', token({ label: 'omit' }, {
      name: 'text',
      toCSSString: (data, resolve) => '"' + resolve(data.label) + '"',
    })],
  ])
  expect(css).not.toContain(': omit;')
  expect(css).not.toContain('width:')
  expect(css).toContain('height: 8px;')
  expect(css).toContain('--lazy-size: 8px;')
  expect(css).toContain('--text: "omit";')
  expect(css.match(/:not\([^\n]+plain/g)).toHaveLength(2)
  expect(read).toHaveBeenCalledTimes(5)
})

test('状态回调读取基础 Token，重复条件使用最后的值，默认 omit 只发状态', () => {
  const size = token('1rem', { name: 'atom-size', address: ':root' })
  const isHovered = stateCondition('&:hover')
  const width = atom(size, [{ hover: '8rem' }, [isHovered, base => multiply(base, 2)]])
  const css = compileRules([
    [['.A'], 'width', width],
    [['.A'], 'height', atom('omit', new Map([[isHovered, size]]))],
  ])
  expect(css).not.toContain('8rem')
  expect(css).toContain('width: calc(var(--atom-size) * 2);')
  expect(css.match(/height: var\(--atom-size\);/g)).toHaveLength(1)
  expect(css.match(/--atom-size: 1rem;/g)).toHaveLength(1)
})

test('Token 回调返回可调用样式内容时保留协议，返回循环生产器时终止编译', () => {
  const content = Object.assign(vi.fn(() => 'wrong'), { toCSSString: () => '8px' })
  const size = token('4px', { name: 'callback-size', state: { hover: () => content } })
  expect(compileRules([[['.Sample'], 'width', size]])).toContain('--callback-size: 8px;')
  expect(content).not.toHaveBeenCalled()
  const loop = () => loop
  const cyclic = token(1, { state: { hover: () => loop } })
  expect(() => compileRules([[['.Sample'], 'opacity', cyclic]])).toThrow(/循环/)
})

test('Atom 作为 Token 的基础值时，条件在变量声明位置展开', () => {
  const size = token(atom(atom('1rem', { hover: '2rem' })), { name: 'conditional-size' })
  const css = compileRules([[['.Sample'], 'width', size]])
  expect(css).toContain('--conditional-size: 1rem;')
  expect(css).toContain('--conditional-size: 2rem;')
  expect(css).toContain('width: var(--conditional-size);')
})

test('变量公式中的两个 Atom 只展开一次，交集读取各自的状态值', () => {
  const size = atom('1rem', { hover: '2rem' })
  const scale = atom(2, { focus: 3 })
  const width = token(multiply(size, scale), { name: 'formula-width' })
  const css = compileRules([[['.Sample'], 'width', width]])
  expect(css.match(/--formula-width: calc/g)).toHaveLength(4)
  expect(css).toContain('--formula-width: calc(2rem * 3);')
})

test('Token 状态回调产生的 Atom 沿用该状态的条件', () => {
  const width = token('1rem', {
    name: 'state-atom',
    state: { hover: () => atom('omit', { focus: '2rem' }) },
  })
  const css = compileRules([[['.Sample'], 'width', width]])
  expect(css).toMatch(/&:hover\s*\{\s*&:focus-visible\s*\{\s*--state-atom: 2rem;/)
})

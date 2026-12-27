/** 验证基础内容与配置分界，状态只在构造表达式时使用。 */
import { expect, test, vi } from 'vitest'
import { parseTokenArgs } from './args-parser'
import { token, tokenBaseContent } from './core'
import { hasJSSContentOutput } from '../content'
import { tokenByName } from './names'

const keys = [
  'default',
  'name',
  'address',
  'registration',
  'onFirstScan',
  'onScan',
  'compileWaveIndex',
].sort()

test('基础内容与配置保留协议字段，只在定义时登记完整名称', () => {
  for (const parsed of [
    parseTokenArgs(2),
    parseTokenArgs(2, 'amount'),
    parseTokenArgs(2, { state: { hover: 4 } }),
  ]) {
    expect(Object.keys(parsed).sort()).toEqual(keys)
    expect(parsed.default).toBe(2)
    expect(parsed.address).toBeUndefined()
    expect(parsed.compileWaveIndex).toBe(0)
  }
  const config = parseTokenArgs(2, 'amount', 'scope')
  expect(config.name).toBe('scope-amount')
  expect(tokenByName(config.name)).toBeUndefined()
  expect('state' in config).toBe(false)
})

test('完整名称与分支共享名称空间，冲突在创建时整组拒绝', () => {
  const first = token(0, { name: 'scope-source', address: '.A', cases: ['scope-case'] })
  expect(() => token(1, { name: 'scope-source', address: '.B' })).toThrow('scope-source')
  expect(() => token(1, 'scope-case')).toThrow('scope-case')
  expect(() => token(1, { name: 'scope-next', cases: ['scope-source'] })).toThrow('scope-source')
  expect(() => token(1, { name: 'scope-next', cases: { free: 0, 'scope-case': 1 } })).toThrow('scope-case')
  expect(() => token(1, { name: 'scope-next', cases: ['scope-next'] })).toThrow('scope-next')
  expect(() => token(1, { name: 'scope-next', cases: ['free', 'free'] })).toThrow('free')
  expect(tokenByName(first.name)).toBe(first)
  expect(tokenByName('scope-case')!(2).dependencies).toContain(first)
  expect(tokenByName('scope-next')).toBeUndefined()
  expect(tokenByName('free')).toBeUndefined()
  const next = token(first, { name: 'scope-next', cases: ['free'] })
  expect(tokenByName('scope-next')).toBe(next)
  expect(tokenByName('free')!(2).dependencies).toContain(next)
})

test('对象和数组始终是原始数据，default 和 state 字段不作为定义解析', () => {
  const data = {
    duration: 200,
    default: '格式数据字段',
    state: { label: '数据内容' },
    hover: 4,
  }
  const values = [data, {}, ['2px', '4px'], []]
  for (const value of values) {
    const parsed = parseTokenArgs(value)
    expect(parsed.default).toBe(value)
    expect('state' in parsed).toBe(false)
  }
  const formatted = token(data, {
    toCSSString: value => `${value.duration}ms`,
  })
  expect(formatted.default).toBe(data)
  const value = tokenBaseContent(formatted)
  expect(hasJSSContentOutput(value) && value.toCSSString()).toBe('200ms')
})

test.each(['2px', 0, false, null, undefined])('无状态值 %s 原样保留', value => {
  const parsed = parseTokenArgs(value)
  expect(parsed.default).toBe(value)
  expect('state' in parsed).toBe(false)
})

test('反查只使用已登记名称，不继承对象原型上的键', () => {
  expect(tokenByName('unknownParserShortcut')).toBeUndefined()
  expect(tokenByName('constructor')).toBeUndefined()
})

test('状态与基础生产器、生命周期及特殊格式在解析时都不执行', () => {
  const base = vi.fn(() => 2),
    hover = vi.fn(() => 4),
    onFirstScan = vi.fn(),
    onCompile = vi.fn(),
    toCSSString = vi.fn(() => '2')
  const parsed = parseTokenArgs(base, {
    state: { hover },
    onFirstScan,
    onCompile,
    toCSSString,
    dependencies: [],
    compileWaveIndex: 3,
  })
  expect(parsed.default).toBe(base)
  expect('state' in parsed).toBe(false)
  expect(parsed.onFirstScan).toBe(onFirstScan)
  expect(parsed.compileWaveIndex).toBe(3)
  for (const callback of [base, hover, onFirstScan, onCompile, toCSSString])
    expect(callback).not.toHaveBeenCalled()
})

if (false) {
  token({})
  token({ size: '2px' })
  token(['2px', '4px'])
  token<{ duration: number }>(
    { duration: 200 },
    { toCSSString: value => `${value.duration}ms` },
  )
  // @ts-expect-error 内容生产器不产生未经表达的普通对象。
  token(() => ({ size: '2px' }))
  // @ts-expect-error 内容生产器不产生 false。
  token(() => false)
  // @ts-expect-error 内容生产器不产生 null。
  token(() => null)
  // @ts-expect-error 状态规则不把 false 作为可编译状态值。
  token(false, { state: { hover: false } })
}

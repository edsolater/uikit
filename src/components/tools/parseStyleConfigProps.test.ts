/**
 * 样式属性输入归一验证。
 *
 * 验证配置优先级、动态字段形状与普通属性身份。
 *
 * 防止新调用语法改变既有配置值或节点输入。
 */
import { expect, test } from 'vitest'
import { createState, flush, val } from '@/foundation'
import { parseStyleConfigProps } from './parseStyleConfigProps'

test('显式字段覆盖前缀字段，保留来源及普通函数身份', () => {
  const gap = createState('2rem')
  const action = () => '执行'
  const symbol = Symbol('业务字段')
  const source = {
    $direction: 'column',
    $gap: gap,
    $grow: true,
    $count: 0,
    $message: '',
    $nullable: null,
    $styleConfig: { $direction: undefined, $grow: false },
    onClick: action,
    [symbol]: '原值',
  }
  const props = parseStyleConfigProps(source)
  expect(props.$styleConfig).toEqual({
    $direction: undefined,
    $gap: gap,
    $grow: false,
    $count: 0,
    $message: '',
    $nullable: null,
  })
  expect(props.onClick).toBe(action)
  expect(props[symbol]).toBe('原值')
  expect('$direction' in props).toBe(false)
  expect(Reflect.get(props, '$direction')).toBeUndefined()
  expect(Reflect.ownKeys(props)).toEqual(['$styleConfig', 'onClick', symbol])
  expect(source.$direction).toBe('column')
  expect(Object.keys(props.$styleConfig)).toEqual([
    '$direction',
    '$gap',
    '$grow',
    '$count',
    '$message',
    '$nullable',
  ])
  const metadata = Object.getOwnPropertySymbols(props.$styleConfig)
  expect(metadata).toHaveLength(1)
  expect(
    Object.getOwnPropertyDescriptor(props.$styleConfig, metadata[0]!),
  ).toMatchObject({ enumerable: false, writable: false })
  expect(Object.getOwnPropertySymbols(source.$styleConfig)).toHaveLength(0)
})

test('已有前缀声明持续反映字段形状，整体来源按消费时读取', () => {
  const source: Record<string, unknown> = {
    title: '内容',
    $direction: undefined,
  }
  const props = parseStyleConfigProps(source)
  expect('$styleConfig' in props).toBe(true)
  expect(Object.hasOwn(props, '$styleConfig')).toBe(true)
  source.$direction = 'column'
  expect('$styleConfig' in props).toBe(true)
  expect(Object.keys(props)).toEqual(['title', '$styleConfig'])
  expect(
    Object.getOwnPropertyDescriptor(props, '$styleConfig')?.get?.(),
  ).toEqual({ $direction: 'column' })
  const config = createState<{ $direction?: string } | undefined>({
    $direction: 'row',
  })
  source.$styleConfig = config
  expect(props.$styleConfig).toEqual({ $direction: 'row' })
  config.set(undefined)
  flush()
  expect(props.$styleConfig).toEqual({ $direction: 'column' })
  delete source.$direction
  expect(props.$styleConfig).toBe(config)
  expect(val(props.$styleConfig)).toBeUndefined()
  delete source.$styleConfig
  expect('$styleConfig' in props).toBe(false)
  expect(Object.keys(props)).toEqual(['title'])
})

test('没有快捷字段时保留原字段值与配置来源身份', () => {
  const ordinary = { title: '内容', onClick: () => {} }
  const configOnly = { $styleConfig: { $gap: '2rem' } }
  expect(parseStyleConfigProps(ordinary).onClick).toBe(ordinary.onClick)
  expect(parseStyleConfigProps(configOnly).$styleConfig).toBe(
    configOnly.$styleConfig,
  )
})

test('美元配置入口聚合同名字段并排除自身容器', () => {
  const gap = createState('12px')
  const source = { $gap: gap, $styleConfig: { $gap: undefined } }
  const props = parseStyleConfigProps(source)
  expect(props.$styleConfig).toEqual({ $gap: undefined })
  expect(Reflect.ownKeys(props)).toEqual(['$styleConfig'])
  expect('$gap' in props).toBe(false)
  expect('$styleConfig' in props).toBe(true)
  expect(Reflect.get(props.$styleConfig, '$styleConfig')).toBeUndefined()
})

test('只消费指定快捷字段并保留显式配置的可枚举符号', () => {
  const material = Symbol('材料')
  let unrelatedReads = 0
  const input = {
    $gap: '8px',
    get $color() { unrelatedReads++; return 'red' },
    $styleConfig: { [material]: '表面' },
  }
  const props = parseStyleConfigProps(input)
  const config = props.$styleConfig
  expect(Reflect.get(config, '$gap')).toBe('8px')
  expect(config[material]).toBe('表面')
  expect(unrelatedReads).toBe(0)
  expect(Reflect.get(config, '$color')).toBe('red')
  expect(unrelatedReads).toBe(1)
})

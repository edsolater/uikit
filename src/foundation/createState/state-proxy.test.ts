/** 验证属性节点的身份、生命周期、可空路径和共享只读空节点。 */
import { createRoot, flush } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createEffect } from '../createEffect'
import { defineStatePlugin, isState, slice, undefinedState, val, type Source, type State } from '../index'
import { createState } from './tools/createState'
import { getStateProxyCore } from './state-proxy-cache'

test('共享空节点的普通属性链复用同一 State，写入当场抛错', async () => {
  const leaf = undefinedState.items[0].label
  expect(leaf).toBe(undefinedState)
  expect(undefinedState.other).toBe(leaf)
  expect(isState(leaf)).toBe(true)
  expect(val(leaf)).toBeUndefined()
  expect(await leaf).toBeUndefined()
  expect(await slice(leaf)).toBeUndefined()
  expect(Reflect.get(leaf, Symbol('字段'))).toBeUndefined()

  const update = vi.fn(() => undefined)
  expect(() => undefinedState.set(undefined)).toThrow('只读')
  expect(() => leaf.set(update)).toThrow('只读')
  expect(update).not.toHaveBeenCalled()
})

test('可空对象的已知字段持续跟随父值、嵌套来源和异步替换', async () => {
  type Config = { header?: Source<{ title: string } | null> }
  const config = createState<Config | undefined>(undefined)
  const title = config.header.title
  expectTypeOf(title).toEqualTypeOf<State<string | undefined>>()
  expectTypeOf(config).not.toHaveProperty('unknownField')
  expectTypeOf(config.header).not.toHaveProperty('typo')
  expect(config.header).not.toBe(undefinedState)
  expect(val(title)).toBeUndefined()

  const header = createState<{ title: string } | null>(null)
  config.set({ header })
  expect(val(title)).toBeUndefined()
  header.set({ title: '新标题' })
  expect(val(title)).toBe('新标题')

  const request = Promise.withResolvers<{ title: string }>()
  config.set({ header: request.promise })
  const selected = slice(title)
  request.resolve({ title: '异步标题' })
  expect(await selected).toBe('异步标题')
  config.set(undefined)
  expect(config.header.title).toBe(title)
  expect(val(title)).toBeUndefined()
})

test('普通空节点可以替换，字段相对写入收到缺失的旧值并回写父节点', () => {
  const data = createState<{ label?: string }>()
  const label = data.label
  const update = vi.fn((previous: string | undefined) => previous ?? '初值')
  label.set(update)
  expect(val(data)).toEqual({ label: '初值' })
  expect(update).toHaveBeenCalledWith(undefined)
  data.set({ label: '替换' })
  expect(val(label)).toBe('替换')
  expect(val(undefinedState.label)).toBeUndefined()
})

test('子作用域首次创建属性节点，退出后重新消费同一属性仍跟随父值', () => {
  const scope = createRoot(dispose => {
    const parent = createState({ label: '初值' })
    const first = createRoot(disposeChild => ({ node: parent.label, disposeChild }))
    expect(val(first.node)).toBe('初值')
    first.disposeChild()
    const observed: string[] = []
    const disposeNext = createRoot(disposeChild => {
      createEffect(parent.label, value => { observed.push(value) })
      return disposeChild
    })
    return { parent, first: first.node, observed, disposeNext, dispose }
  })
  try {
    flush()
    expect(scope.parent.label).toBe(scope.first)
    expect(scope.observed).toEqual(['初值'])
    scope.parent.set({ label: '后值' })
    flush()
    expect(scope.observed).toEqual(['初值', '后值'])
    expect(val(scope.first)).toBe('后值')
  } finally { scope.disposeNext(); scope.dispose() }
})

test('首次访问只登记当前节点，后来增加的实例及原型成员仍优先于缓存字段', () => {
  const row = createState({ header: { title: '初值' } })
  expect(getStateProxyCore(row)).toBeUndefined()
  const header = row.header
  expect(getStateProxyCore(row)).toBeDefined()
  expect(getStateProxyCore(header)).toBeUndefined()
  const title = header.title
  expect(getStateProxyCore(header)).toBeDefined()
  expect(getStateProxyCore(title)).toBeUndefined()
  expect(val(title)).toBe('初值')
  expect(getStateProxyCore(title)).toBeDefined()
  expect(row.header.title).toBe(title)

  Object.defineProperty(header, 'title', { configurable: true, value: '实例成员' })
  expect(header.title).toBe('实例成员')
  Reflect.deleteProperty(header, 'title')
  Object.setPrototypeOf(header, Object.create(Object.getPrototypeOf(header), {
    title: { value: '原型成员' },
  }))
  expect(header.title).toBe('原型成员')
})

test('快捷读取保留插件读方法及访问器的当前接收者，外层代理继续按原协议读取', () => {
  const plugin = defineStatePlugin({
    defaults: {},
    controller: () => ({}),
    exec: ({ state }) => ({
      _read(this: unknown) { return this === state ? 7 : 3 },
    }),
  })
  const node = createState(1, { plugin: [plugin] })
  expect(val(node)).toBe(7)
  expect(val(node)).toBe(7)
  const outer = new Proxy(node, {})
  expect(val(outer)).toBe(3)
  expect(getStateProxyCore(outer)).toBeUndefined()

  Object.defineProperty(node, '_read', {
    get(this: unknown) {
      const receiver = this
      return function (this: unknown) { return receiver === node && this === node ? 9 : 2 }
    },
  })
  expect(val(node)).toBe(9)
  expect(val(outer)).toBe(2)
})

/** 验证属性节点的身份、生命周期、可空路径和共享只读空节点。 */
import { callableObjectSymbol, isCallable, isFunction } from '@edsolater/fnkit'
import { createRoot, flush, NotReadyError } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createEffect } from '../createEffect'
import { defineStatePlugin, isState, slice, undefinedState, val, type Source, type State } from '../index'
import { set } from './tools/set'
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

test('不同实例的同名属性节点和插件分别读写各自的父值', () => {
  const plugin = defineStatePlugin({
    defaults: {},
    controller: () => ({}),
    exec: ({ state }) => ({ get stamp() { return val(state) } }),
  })
  const a = createState({ name: '甲' }, { plugin: [plugin] })
  const b = createState({ name: '乙' }, { plugin: [plugin] })
  const left = a.name
  const right = b.name
  left.set('甲一')
  right.set('乙一')
  left.set('甲二')
  flush()
  expect([val(left), val(right)]).toEqual(['甲二', '乙一'])
  expect([a.stamp, b.stamp]).toEqual([{ name: '甲二' }, { name: '乙一' }])
  expect(getStateProxyCore(a)).not.toBe(getStateProxyCore(b))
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

test('传递函数节点和取属性不求值，身份查询只读取，调用执行当前函数一次', () => {
  /** 分别记录读取与调用，避免提前执行被结果缓存掩盖。 */
  const first = vi.fn((text: string) => text.length)

  /** 保存属性节点时不能执行这个来源。 */
  const read = vi.fn(() => ({ run: first, name: '初值' }))

  /** 父值同时声明函数和容易与原生函数冲突的 name。 */
  const data = createState(read)

  /** 更新前保存的节点必须调用最新回调。 */
  const run = data.run
  expect(isCallable(run)).toBe(true)
  expect(isState(run)).toBe(true)
  expect(read).not.toHaveBeenCalled()
  expect(isFunction(run)).toBe(true)
  expect(read).toHaveBeenCalledOnce()
  expect(val(run)).toBe(first)
  expect(first).not.toHaveBeenCalled()
  expect(run('文本')).toBe(2)
  expect(first).toHaveBeenCalledOnce()

  /** 新回调抛出的原始错误应交给调用方。 */
  const error = new Error('回调失败')

  /** 记录替换后的实际执行次数。 */
  const next = vi.fn((_text: string): number => { throw error })
  data.set({ run: next, name: '替换' })
  expect(data.run).toBe(run)
  expect(() => run('替换')).toThrow(error)
  expect(next).toHaveBeenCalledOnce()
  expect(val(data.name)).toBe('替换')
  expectTypeOf(run).returns.toEqualTypeOf<number>()
  expectTypeOf(run).parameter(0).toEqualTypeOf<string>()
  expectTypeOf<State<any>>().not.toBeAny()
  expectTypeOf<State<never>>().not.toBeNever()
  expectTypeOf<State<(() => string) | undefined>>().not.toBeFunction()
})

test('对象方法读取当前父值，独立保存的回调保留调用现场', () => {
  /** 父值和独立接收者分别给出不同名字。 */
  const record = { name: '原值', label() { return this.name } }

  /** 直接调用时以原始记录为接收者。 */
  const data = createState(record)

  /** 转交后以新对象为接收者。 */
  const other = { name: '独立', label: data.label }
  expect(data.label()).toBe('原值')
  expect(other.label()).toBe('独立')
  expect(val(createState([1, 2]).length)).toBe(2)
})

test('函数来源作为构造、派生和写入参数时只传递函数，不当作更新器执行', () => {
  /** 读取源与执行回调各有独立计数。 */
  const action = vi.fn(() => 1)

  /** 构造及登记写入时不应执行的读取函数。 */
  const read = vi.fn(() => action)

  /** 同一个惰性回调来源。 */
  const input = createState(read)

  /** 直接跟随来源。 */
  const copy = createState(input)

  /** 通过显式转换跟随来源。 */
  const mapped = createState(input, callback => callback)

  /** 通过写入接入来源。 */
  const target = createState(() => action)
  target.set(input)
  expect(read).not.toHaveBeenCalled()
  expectTypeOf(val(copy)).toEqualTypeOf<typeof action>()
  expectTypeOf(val(mapped)).toEqualTypeOf<typeof action>()
  expect(set(target, input)).toBe(target)
  expect(val(copy)).toBe(action)
  expect(val(mapped)).toBe(action)
  expect(val(target)).toBe(action)
  expect(action).not.toHaveBeenCalled()
})

test('判断普通函数跟随完成值变化，未就绪的调用保留等待语义', async () => {
  /** 等待中的函数来源。 */
  const pending = Promise.withResolvers<() => number>()

  /** 调用等待中的节点不会吞掉原生等待信号。 */
  const node = createState(pending.promise)
  expect(isCallable(node)).toBe(true)
  expect(() => node()).toThrow(NotReadyError)
  pending.resolve(() => 3)
  await node
  expect(node()).toBe(3)
  expect(isFunction(node)).toBe(true)

  /** 不同完成值共用同一节点。 */
  const value = createState<unknown>(1)
  expect(isFunction(value)).toBe(false)
  value.set(() => Object.assign(() => 4, { [callableObjectSymbol]: true }))
  expect(isFunction(value)).toBe(false)
  value.set(() => () => 5)
  expect(isFunction(value)).toBe(true)
})

test('副作用读取零参函数 State 时交付函数本身，不提前执行回调', () => {
  /** 只有事件发生时才执行的业务动作。 */
  const action = vi.fn(() => 1)

  /** 观察者只接收动作。 */
  const receive = vi.fn()
  createRoot(dispose => {
    createEffect(createState(() => action), value => {
      expectTypeOf(value).toEqualTypeOf<typeof action>()
      receive(value)
    })
    flush()
    expect(receive).toHaveBeenCalledWith(action)
    expect(action).not.toHaveBeenCalled()
    dispose()
  })
})

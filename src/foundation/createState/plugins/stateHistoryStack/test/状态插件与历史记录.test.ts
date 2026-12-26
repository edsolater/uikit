/** 验证 State 的插件成员与有效值历史。 */
import { isCallable } from '@edsolater/fnkit'
import { createMemo, createRoot, flush } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import {
  createState,
  val,
  defineStatePlugin,
  isState,
  slice,
  stateHistoryStack,
  type State,
  type StatePlugin,
  type StatePluginContext,
} from '../../../../index'

/**
 * 按变化顺序记录每次的旧值和新值。
 * @param arg1 - 提供 State 的变化监听
 * @returns 调用 changes() 可读取全部记录
 */
function installChanges({ trackChanges }: StatePluginContext<number>) {
  return {
    changes: trackChanges<[number, number][]>(
      [],
      (previous, current, changes) => [...changes, [previous, current]],
    ),
  }
}

const changes = defineStatePlugin({
  defaults: {},
  controller: () => ({}),
  exec: installChanges,
})

test('配置只产生插件，默认与派生配置经 State 各执行一次', () => {
  const executions = vi.fn()
  const labelled = defineStatePlugin({
    defaults: { label: '默认', suffix: '。' },
    controller: config => ({ label: config.label }),
    exec: (_context, config) => {
      executions(config.label)
      return { label: config.label, describe: () => config.label + config.suffix }
    },
  })
  const first_ = labelled.withConfig({ label: '甲' })
  const second_ = labelled.withConfig({ label: '乙' })
  const { plugin: marked_, controller } = first_.withConfig({ suffix: '！' })

  expectTypeOf<typeof installChanges>().not.toExtend<StatePlugin<number>>()
  expectTypeOf<{ changes: () => [] }>().not.toExtend<StatePlugin<number>>()
  expectTypeOf(changes).not.toExtend<StatePlugin<string>>()
  expectTypeOf(first_.plugin).toEqualTypeOf<typeof first_>()
  expect(executions).not.toHaveBeenCalled()
  expect(first_).not.toBe(labelled)
  expect(second_).not.toBe(first_)
  expect(marked_).not.toBe(first_)
  expect(first_.controller).not.toBe(second_.controller)
  expect(first_.controller).not.toBe(controller)
  expect(controller).toBe(marked_.controller)
  expect(controller.label).toBe('甲')
  expect([labelled.controller.label, first_.controller.label, second_.controller.label]).toEqual(['默认', '甲', '乙'])
  for (const plugin of [labelled, first_, second_, marked_]) {
    expect(plugin.plugin).toBe(plugin)
    expect(isCallable(plugin)).toBe(false)
  }
  expect(stateHistoryStack.plugin).toBe(stateHistoryStack)

  const baseline = createState(2, { plugin: [labelled] })
  const stateA = createState(2, { plugin: [first_] })
  const stateB = createState(2, { plugin: [second_] })
  const stateMarked = createState(2, { plugin: [marked_] })
  expectTypeOf(stateA.label).toEqualTypeOf<string>()
  expectTypeOf(stateA.describe).returns.toEqualTypeOf<string>()
  expect([baseline.label, stateA.label, stateB.label]).toEqual(['默认', '甲', '乙'])
  expect(stateA.describe()).toBe('甲。')
  expect(stateMarked.describe()).toBe('甲！')
  expect(executions.mock.calls).toEqual([['默认'], ['甲'], ['乙'], ['甲']])
  stateA.set(5)
  flush()
  expect(executions).toHaveBeenCalledTimes(4)
})

test('历史在原 State 上同步读取，各实例独立，两次提交之间无需读取历史', () => {
  const scope = createRoot(dispose => {
    const history_ = stateHistoryStack.withConfig()
    const first = createState(2, {
      plugin: [history_, changes],
    })
    return { first, second: createState('a', { plugin: [history_.plugin] }), dispose }
  })
  const { first, second, dispose } = scope
  try {
    expectTypeOf(first.prev).toEqualTypeOf<number | undefined>()
    expectTypeOf<ReturnType<typeof first.set>['prev']>().toEqualTypeOf<number | undefined>()
    expectTypeOf(first.changes).returns.toEqualTypeOf<[number, number][]>()
    expectTypeOf(second.prev).toEqualTypeOf<string | undefined>()
    expect(isState(first)).toBe(true)
    expect(isState(second)).toBe(true)
    expect(first.prev).toBeUndefined()
    expect(first.set(5)).toBe(first)
    flush()
    expect(val(first)).toBe(5)
    expect(first.prev).toBe(2)
    first.set(7)
    flush()
    first.set(9)
    second.set('b')
    flush()
    expect(val(first)).toBe(9)
    expect(first.prev).toBe(7)
    expect(first.changes()).toEqual([[2, 5], [5, 7], [7, 9]])
    expect(second.prev).toBe('a')
  } finally {
    dispose()
  }
})

test('上游批次和相等判断共同决定历史，单独读取 prev 也能响应', () => {
  const scope = createRoot(dispose => {
    const upstream = createState(2)
    const state = createState(upstream, {
      equals: (previous, current) => previous % 2 === current % 2,
      plugin: [stateHistoryStack],
    })
    const prev = createMemo(() => state.prev)
    const frame = createMemo<[number, number | undefined]>(() => [val(state), state.prev])
    return { upstream, state, prev, frame, dispose }
  })
  const { upstream, state, prev, frame, dispose } = scope
  try {
    upstream.set(3)
    upstream.set(4)
    flush()
    expect(frame()).toEqual([2, undefined])
    upstream.set(5)
    flush()
    expect(frame()).toEqual([5, 2])
    expect(prev()).toBe(2)
    upstream.set(6)
    flush()
    expect(frame()).toEqual([6, 5])
    expect(prev()).toBe(5)
    expect(state.prev).toBe(5)
  } finally {
    dispose()
  }
})

test('尚未完成的 Promise 不入栈，初次完成无上一个值，释放作用域后停止跟随', async () => {
  const initial = Promise.withResolvers<number>()
  const later = Promise.withResolvers<number>()
  const upstream = createState(initial.promise)
  const scope = createRoot(dispose => {
    const state = createState(upstream, { plugin: [stateHistoryStack] })
    return { state, dispose }
  })
  const { state, dispose } = scope
  try {
    expect(state.prev).toBeUndefined()
    initial.resolve(2)
    expect(await slice(state)).toBe(2)
    expect(state.prev).toBeUndefined()
    upstream.set(later.promise)
    flush()
    later.resolve(5)
    expect(await slice(state)).toBe(5)
    expect(state.prev).toBe(2)
    upstream.set(new Promise(() => {}))
    flush()
    expect(state.prev).toBe(2)
  } finally {
    dispose()
  }
  upstream.set(9)
  flush()
  expect(val(upstream)).toBe(9)
  expect(state.prev).toBe(2)
})

test('equals: false 发布相同值时也把前值交给插件', () => {
  const state = createState(2, { equals: false, plugin: [stateHistoryStack] })
  state.set(2)
  flush()
  expect(state.prev).toBe(2)
  state.set(5)
  flush()
  state.set(9)
  flush()
  expect(state.prev).toBe(5)
})

test('只有安装插件的 State 才获得插件成员', () => {
  const state = createState(2)
  expectTypeOf(state).toEqualTypeOf<State<number>>()
  expectTypeOf(createState(2, { plugin: [] })).toEqualTypeOf<State<number>>()
  expect(state).not.toHaveProperty('prev')
})

test.each([true, false])('条件选择的插件和成员不会被推导成同时存在（%s）', enabled => {
  const a = defineStatePlugin({ defaults: {}, controller: () => ({}), exec: () => ({ a: 'A' }) })
  const b = defineStatePlugin({ defaults: {}, controller: () => ({}), exec: () => ({ b: 'B' }) })
  const state = createState(2, { plugin: [enabled ? a : b, stateHistoryStack] })
  const optional = createState(2, { plugin: enabled ? [a] : [] })
  expectTypeOf(state).not.toHaveProperty('a')
  expectTypeOf(state).not.toHaveProperty('b')
  expectTypeOf(state.prev).toEqualTypeOf<number | undefined>()
  expectTypeOf(optional).not.toHaveProperty('a')
  expect(state).toHaveProperty(enabled ? 'a' : 'b')
  expect(state).not.toHaveProperty(enabled ? 'b' : 'a')
  expect('a' in optional).toBe(enabled)
})

test('插件执行由宿主绑定配置，定义时的 State 值类型须由插件声明', () => {
  const unrestricted = defineStatePlugin({
    defaults: {},
    controller: () => ({}),
    /**
     * 验证通用插件不假定宿主的值类型。
     * @param arg1 - 未限定值类型的宿主上下文
     * @returns current 方法，沿用宿主的值类型
     */
    exec({ state }) {
      if (false) {
        // @ts-expect-error 通用插件无法假定 State 接受字符串。
        state.set('错误类型')
      }
      return { current: state.accessor }
    },
  })
  expect(createState('原值', { plugin: [unrestricted] }).current()).toBe('原值')

  const plugin = defineStatePlugin({
    defaults: { prefix: 'a' },
    controller: () => ({}),
    exec({ state }: StatePluginContext<number>, config = { prefix: '?' }) {
      expectTypeOf(val(state)).toEqualTypeOf<number>()
      return { prefix: config.prefix }
    },
  })
  expectTypeOf(plugin.exec).parameters.toEqualTypeOf<[context: StatePluginContext<number>]>()
  expect(createState(2, { plugin: [plugin.withConfig({ prefix: 'b' })] }).prefix).toBe('b')
})

/** 验证 createState 的参数识别与构造取值契约。 */
import { expect, expectTypeOf, test, vi } from 'vitest'
import { NotReadyError, createRoot, createSignal, flush } from 'solid-js'
import type { State } from '../index'
import { createState } from './createState'
import { slice } from './slice'
import { val } from './val'
import { state } from './state'
import { isState } from '../core'
import { defineStatePlugin } from '../plugins/state-plugin'
import type { StatePluginContext } from '../plugins/state-plugin'

test('数组索引与长度返回稳定 State，条目属性跟随父数组替换', () => {
  /** 可通过索引继续读取对象字段的数组。 */
  const items = createState([{ label: '甲' }, { label: '乙' }])
  /** 后续持续跟随数组位置的条目。 */
  const item = items[0]
  /** 后续持续跟随数组长度的节点。 */
  const length = items.length
  expect(isState(item)).toBe(true)
  expect(isState(length)).toBe(true)
  expect(item).toBe(items[0])
  expect(length).toBe(items.length)
  expectTypeOf(item).toMatchTypeOf<State<{ label: string }>>()
  expectTypeOf(length).toMatchTypeOf<State<number>>()
  expect(`${item.label}/${length}`).toBe('甲/2')
  items.set([{ label: '丙' }])
  expect(`${item.label}/${length}`).toBe('丙/1')
})

test('属性写入转交父节点，重复访问共用写入且相对函数保持惰性', () => {
  /** 验证写入不会提前执行父来源。 */
  const initialize = vi.fn(() => ({ count: 1, label: '保留' }))
  /** 待写入的父对象。 */
  const data = createState(initialize)
  /** 重复取得同一个属性节点。 */
  const first = data.count
  /** 只应在读取时执行一次的更新。 */
  const increment = vi.fn((n: number) => n + 1)
  expect(first.set(increment)).toBe(first)
  expect(data.count).toBe(first)
  expect(initialize).not.toHaveBeenCalled()
  expect(increment).not.toHaveBeenCalled()
  expect(val(data)).toEqual({ count: 2, label: '保留' })
  expect(val(data.count)).toBe(2)
  expect(initialize).toHaveBeenCalledTimes(1)
  expect(increment).toHaveBeenCalledTimes(1)
  data.count.set(9)
  expect(val(first)).toBe(9)
  expect(val(data).count).toBe(9)
})

test('嵌套属性写入保留相邻字段及旧对象，既有切片独立交付', async () => {
  /** 写入时不应被修改的原对象。 */
  const original = { field: { count: 1 }, sibling: { label: '保留' } }
  /** 接受嵌套写入的父对象。 */
  const data = createState(original)
  /** 写入前已经交出的父值切片。 */
  const before = slice(data)
  data.field.count.set(9)
  expect(val(data).field.count).toBe(9)
  expect(val(data).sibling).toBe(original.sibling)
  expect(original.field.count).toBe(1)
  expect(await before).toBe(original)
  expect(val(data.field.count)).toBe(9)
})

test('数组索引和长度写入转交数组，后续父替换继续传入既有节点', () => {
  /** 初始数组保留原内容。 */
  const original = ['甲', '乙']
  /** 支持索引与长度更新的父节点。 */
  const items = createState(original)
  /** 持续跟随索引零的节点。 */
  const first = items[0]
  items[0].set('丙')
  expect(val(items)).toEqual(['丙', '乙'])
  expect(original).toEqual(['甲', '乙'])
  items.length.set(1)
  expect(val(items)).toEqual(['丙'])
  expect(val(items.length)).toBe(1)
  items.set(['丁', '戊'])
  expect(val(first)).toBe('丁')
  expect(val(items.length)).toBe(2)
})

test('属性写入接受 Promise，切片等待该属性完成', async () => {
  /** 通过属性 set 提交的请求。 */
  const request = Promise.withResolvers<number>()
  /** 持有异步属性的父对象。 */
  const data = createState({ count: 1 })
  data.count.set(request.promise)
  /** 写入后选定的属性切片。 */
  const selected = slice(data.count)
  request.resolve(7)
  expect(await selected).toBe(7)
  expect(val(data.count)).toBe(7)
})

test('字符串长度从原始值读取，不提供长度 State', () => {
  /** 字符串本身通过 val 消费。 */
  const text = createState('正文')
  expect(val(text).length).toBe(2)
  expectTypeOf<'length' extends keyof typeof text ? true : false>().toEqualTypeOf<false>()
})

test('一项输入和带选项的两项输入都表达 sideEffect', () => {
  /** 普通值输入。 */
  const direct = createState(7)
  /** 具有合法选项字段的第二项。 */
  const configured = createState(8, { name: '数量', equals: false })
  expect(val(direct)).toBe(7)
  expect(val(configured)).toBe(8)
})

test('两项输入的函数第二项是 sideEffect，读取时接收 compute 的完成值', () => {
  /** 读取前不应执行的业务函数。 */
  const action = vi.fn((value: number) => value * 2)
  /** 第一项提供构造取值，第二项提供读取计算。 */
  const node = createState(3, action)
  expect(action).not.toHaveBeenCalled()
  /** 先消费一次，参数识别测试不约束 Core 的首次读取阶段。 */
  val(node)
  expect(val(node)).toBe(6)
  expect(val(node)).toBe(6)
  expect(action).toHaveBeenCalledExactlyOnceWith(3)
})

test('三项输入的末项明确是选项，空对象也成立', () => {
  /** 明确提供三项参数的节点。 */
  const node = createState(4, (value: number) => value + 1, {})
  /** 先消费一次，聚焦第三项位置所表达的参数绑定。 */
  val(node)
  expect(val(node)).toBe(5)
})

test('map 不再是 createState 选项，第二项仅含 map 时作为对象数据', () => {
  /** 不应被对象数据消费的函数。 */
  const mapper = vi.fn((value: number) => value + 1)

  /** map 没有选项身份，整个对象保留原引用。 */
  const payload = { map: mapper }

  /** 第二项对象仍采用普通值输入规则。 */
  const node = createState(3, payload)

  expectTypeOf(node).toEqualTypeOf<State<typeof payload>>()
  expect(val(node)).toBe(payload)
  expect(mapper).not.toHaveBeenCalled()
  if (false) {
    // @ts-expect-error 第三项是 options，已不提供 map 选项。
    createState(1, (value: number) => value, { map: mapper })
  }
})

test('合法选项字段按存在性识别，值为 undefined 也属于选项', () => {
  /** name 字段存在，第二项应作为选项处理。 */
  const node = createState(7, { name: undefined })
  expect(val(node)).toBe(7)
})

test('State 与 State 数组优先按来源处理，即使附带选项同名字段', () => {
  /** State 身份优先于同名属性。 */
  const source = Object.assign(createState(2), { name: '来源' })
  /** State 数组同样属于值输入。 */
  const sources = Object.assign([source, createState(3)] as const, { name: '来源组' })
  /** 分别消费来源，核对 State 身份优先于选项痕迹。 */
  const single = createState(1, source)
  /** 数组来源经过同一参数识别入口。 */
  const multiple = createState(1, sources)
  expectTypeOf(multiple).toMatchTypeOf<State<number | [number, number]>>()
  val(single)
  val(multiple)
  expect(val(single)).toBe(2)
  expect(val(multiple)).toEqual([2, 3])
})

test('构造来源的值可以写入，State 元组保留各位置的类型', () => {
  /** 一个数字和一个字符串按构造顺序交付，随后由异步布尔值覆盖。 */
  const node = createState([createState(1), createState('文字')], Promise.resolve(true))
  expectTypeOf(node).toEqualTypeOf<State<[number, string] | boolean>>()
})

test('Promise 第二项作为 sideEffect，切片交付其完成值', async () => {
  /** Promise 输入的实际数据。 */
  const payload = { name: '内容' }
  /** 第二项 Promise 应作为读取来源。 */
  const node = createState(1, Promise.resolve(payload))
  expect(await slice(node)).toBe(payload)
})

test('default 与 initialValue 表达值，onInit 与 compute 表达执行', () => {
  /** 在值语义中必须作为数据保留的函数。 */
  const handler = vi.fn(() => 7)
  expect(val(createState((value: typeof handler) => value, { default: handler }))).toBe(handler)
  expect(val(createState((value: typeof handler) => value, { initialValue: handler }))).toBe(handler)
  expect(handler).not.toHaveBeenCalled()
  expect(val(createState((value: number) => value, { onInit: handler }))).toBe(7)
  expect(handler).toHaveBeenCalledTimes(1)
  expect(val(createState((value: number) => value, { compute: handler }))).toBe(7)
  expect(handler).toHaveBeenCalledTimes(2)
})

test('构造选项按 compute、onInit、initialValue、default 的优先级选择', () => {
  /** 未选中的函数不能被调用。 */
  const lower = vi.fn(() => 2)
  /** 选中的 compute 只执行一次。 */
  const highest = vi.fn(() => 4)
  /** 四项同时存在时取最具体项。 */
  const node = createState((value: number) => value, {
    default: 1, initialValue: 2, onInit: lower, compute: highest,
  })
  expect(val(node)).toBe(4)
  expect(lower).not.toHaveBeenCalled()
  expect(highest).toHaveBeenCalledTimes(1)
  expect(val(createState((value: number) => value, { default: 1, initialValue: 2 }))).toBe(2)
  expect(val(createState((value: number) => value, { default: 1, initialValue: 2, onInit: lower }))).toBe(2)
  expect(lower).toHaveBeenCalledTimes(1)
})

test('最高优先级的显式 undefined 不回退到低优先级取值', () => {
  /** 明确的 undefined 也是 compute 的输入。 */
  const node = createState((value: undefined) => value, { default: 9, compute: undefined })
  expect(val(node)).toBeUndefined()
})

test('compute 的 Promise 与 State 数组先取得完成值，再作为 sideEffect 参数', async () => {
  /** 异步构造取值。 */
  const request = Promise.withResolvers<number>()
  /** 必须等到 compute 完成才能执行的函数。 */
  const action = vi.fn((value: number) => value + 1)
  /** Promise 构造输入与读取动作。 */
  const node = createState(request.promise, action)
  /** 先消费构造等待，参数绑定在 compute 完成后验证。 */
  expect(() => val(node)).toThrow(NotReadyError)
  expect(action).not.toHaveBeenCalled()
  request.resolve(8)
  await request.promise
  expect(await slice(node)).toBe(9)
  expect(action).toHaveBeenCalledExactlyOnceWith(8)
  /** 显式 State 元组的完成值。 */
  const tuple = createState([createState(2), createState('文本')], (values: [number, string]) => values)
  val(tuple)
  expect(val(tuple)).toEqual([2, '文本'])
})

test('两项参数的空对象是 sideEffect 值，第三项空对象才是 options', () => {
  /** 没有选项痕迹的普通数据对象。 */
  const payload = {}
  /** 空对象的完成值类型不应误认成第一项数字。 */
  const node = createState(3, payload)
  expectTypeOf(node).toEqualTypeOf<State<{}>>()
  expect(val(node)).toBe(payload)
  expect(val(createState(3, (value: number) => value, {}))).toBe(3)
})

test('带合法选项字段的 PromiseLike 仍是 sideEffect 来源', async () => {
  /** 具有 name 字段的异步来源。 */
  const source = {
    name: '异步来源',
    then(resolve: (value: number) => void) { resolve(12) },
  }
  expect(await slice(createState(3, source))).toBe(12)
})

test('位置明确的 compute 优先于 options 中的构造别名', () => {
  /** 被位置参数覆盖的 compute 不应执行。 */
  const ignored = vi.fn(() => 99)
  /** 位置参数是明确的构造计算。 */
  const selected = vi.fn(() => 3)
  /** 同一角色按明确的位置参数取值。 */
  const node = createState(selected, (value: number) => value + 1, { compute: ignored })
  /** 只检验位置参数绑定，不将首次读取规则纳入本轮工厂范围。 */
  val(node)
  expect(val(node)).toBe(4)
  expect(selected).toHaveBeenCalledTimes(1)
  expect(ignored).not.toHaveBeenCalled()
})

test('值语义的 sideEffect 完成类型不包含构造选项对象', () => {
  /** 普通值在构造阶段已覆盖取值结果。 */
  const node = createState('side', { default: 3 })
  expectTypeOf(node).toMatchTypeOf<State<string>>()
  expect(val(node)).toBe('side')
})

test.each(['State', '原生 signal'] as const)('有 compute 时 sideEffect 额外读取的 %s 不成为依赖', kind => {
  /** 构造依赖与额外读取位于同一测试作用域。 */
  const scope = createRoot(dispose => {
    /** 唯一声明的构造依赖。 */
    const input = createState(1)

    /** sideEffect 中额外读取的 State。 */
    const offset = createState(10)

    /** sideEffect 中额外读取的原生来源。 */
    const [nativeOffset, setNativeOffset] = createSignal(10)

    /** 两种来源使用相同的业务读法。 */
    const readOffset = kind === 'State' ? () => val(offset) : nativeOffset

    /** 构造计算只能执行一次。 */
    const compute = vi.fn(() => val(input))

    /** 读取时仍取得额外来源的当下值，但不订阅它。 */
    const action = vi.fn((value: number) => ({ count: value + readOffset() }))

    /** 由 compute 固定依赖安排后续工作。 */
    const node = createState(compute, action)

    /**
     * 更改当前参数选择的额外来源。
     */
    function updateOffset(value: number) {
      if (kind === 'State') offset.set(value)
      else setNativeOffset(value)
    }

    return { input, compute, action, node, updateOffset, dispose }
  })
  try {
    expect(scope.compute).toHaveBeenCalledTimes(1)
    expect(scope.action).not.toHaveBeenCalled()
    scope.input.set(2)
    flush()
    expect(scope.action).not.toHaveBeenCalled()

    /** 首次读取的缓存对象。 */
    const first = val(scope.node)

    expect(first).toEqual({ count: 11 })
    expect(scope.action).toHaveBeenCalledExactlyOnceWith(1)
    scope.updateOffset(20)
    flush()
    expect(val(scope.node)).toBe(first)
    expect(scope.action).toHaveBeenCalledTimes(1)
    scope.input.set(3)
    flush()
    expect(scope.action).toHaveBeenCalledTimes(1)

    /** 声明的依赖变化后才重新执行，参数仍是构造结果。 */
    const second = val(scope.node)

    expect(second).toEqual({ count: 21 })
    expect(second).not.toBe(first)
    expect(val(scope.node)).toBe(second)
    expect(scope.action).toHaveBeenCalledTimes(2)
    expect(scope.action).toHaveBeenNthCalledWith(2, 1)
    expect(scope.compute).toHaveBeenCalledTimes(1)
  } finally {
    scope.dispose()
  }
})

test('onInit 与 compute 返回的函数作为完成数据保留，不二次调用', () => {
  /** 构造函数返回的业务函数数据。 */
  const handler = vi.fn(() => 7)
  /** 取出函数数据的构造调用。 */
  const onInit = vi.fn(() => handler)
  /** 同样返回函数数据的 compute。 */
  const compute = vi.fn(() => handler)
  /** 只原样交付参数的读取阶段函数。 */
  const identity = (value: typeof handler) => value
  /** 使用 onInit 构造。 */
  const first = createState(identity, { onInit })
  /** 使用 compute 构造。 */
  const second = createState(identity, { compute })
  val(first)
  val(second)
  expect(val(first)).toBe(handler)
  expect(val(second)).toBe(handler)
  expect(onInit).toHaveBeenCalledTimes(1)
  expect(compute).toHaveBeenCalledTimes(1)
  expect(handler).not.toHaveBeenCalled()
})

test('compute 构造一次，首次读取执行 sideEffect 并缓存同一结果对象', () => {
  /** 自动释放测试中的订阅。 */
  const scope = createRoot(dispose => {
    /** 构造阶段读取的来源。 */
    const input = createState(1)
    /** compute 的调用次数属于业务行为。 */
    const compute = vi.fn(() => val(input))
    /** 读取阶段产生的对象。 */
    const action = vi.fn((value: number) => ({ count: value + 10 }))
    /** 构造与读取使用不同的执行时机。 */
    const node = createState(compute, action)
    return { input, compute, action, node, dispose }
  })
  try {
    expect(scope.compute).toHaveBeenCalledTimes(1)
    expect(scope.action).not.toHaveBeenCalled()
    scope.input.set(50)
    flush()
    expect(scope.compute).toHaveBeenCalledTimes(1)
    expect(scope.action).not.toHaveBeenCalled()
    /** 首次读取必须执行 sideEffect。 */
    const first = val(scope.node)
    expect(first).toEqual({ count: 11 })
    expect(scope.action).toHaveBeenCalledExactlyOnceWith(1)
    expect(val(scope.node)).toBe(first)
    expect(scope.action).toHaveBeenCalledTimes(1)
  } finally {
    scope.dispose()
  }
})

test('显式 compute 为 undefined 时仍不追踪 sideEffect 的额外读取', () => {
  /** 显式 undefined 构造输入与省略 compute 不同。 */
  const scope = createRoot(dispose => {
    /** 只在 sideEffect 中读取的来源。 */
    const offset = createState(10)

    /** 接收固定的 undefined，返回可比对身份的对象。 */
    const action = vi.fn((value: undefined) => ({ value, count: val(offset) }))

    /** compute 字段存在，所以 sideEffect 不收集依赖。 */
    const node = createState(action, { compute: undefined })

    return { offset, action, node, dispose }
  })
  try {
    /** 首读的完成对象。 */
    const first = val(scope.node)

    expect(first).toEqual({ value: undefined, count: 10 })
    expect(scope.action).toHaveBeenCalledExactlyOnceWith(undefined)
    scope.offset.set(20)
    flush()
    expect(val(scope.node)).toBe(first)
    expect(scope.action).toHaveBeenCalledTimes(1)
  } finally {
    scope.dispose()
  }
})

test('没有 compute 时 sideEffect 首读追踪依赖，切换分支后退出旧来源', () => {
  /** 动态来源由读取时的分支决定。 */
  const scope = createRoot(dispose => {
    /** 决定实际读取的分支。 */
    const choose = createState(true)

    /** 初始分支来源。 */
    const left = createState(10)

    /** 后续分支来源。 */
    const right = createState(20)

    /** 没有 compute，业务读取负责建立动态依赖。 */
    const action = vi.fn(() => ({ count: val(val(choose) ? left : right) }))

    /** 不归一出空 compute 的单来源写法。 */
    const node = createState(action)

    return { choose, left, right, action, node, dispose }
  })
  try {
    expect(scope.action).not.toHaveBeenCalled()
    expect(val(scope.node)).toEqual({ count: 10 })
    scope.choose.set(false)
    flush()
    expect(scope.action).toHaveBeenCalledTimes(1)

    /** 新分支的缓存对象。 */
    const second = val(scope.node)

    expect(second).toEqual({ count: 20 })
    scope.left.set(30)
    flush()
    expect(val(scope.node)).toBe(second)
    expect(scope.action).toHaveBeenCalledTimes(2)
    scope.right.set(40)
    flush()
    expect(scope.action).toHaveBeenCalledTimes(2)
    expect(val(scope.node)).toEqual({ count: 40 })
    expect(scope.action).toHaveBeenCalledTimes(3)
  } finally {
    scope.dispose()
  }
})

test('异步 compute 只调用一次，完成后与依赖更新都沿用同一结果', async () => {
  /** 构造阶段发起的请求。 */
  const request = Promise.withResolvers<number>()
  /** 构造阶段收集的来源。 */
  const input = createState(1)
  /** compute 的执行在请求开始时发生一次。 */
  const compute = vi.fn(() => {
    val(input)
    return request.promise
  })
  /** 请求完成后才接收参数。 */
  const action = vi.fn((value: number) => ({ count: value + 1 }))
  /** 异步构造节点。 */
  const node = createState(compute, action)
  expect(compute).toHaveBeenCalledTimes(1)
  expect(() => val(node)).toThrow(NotReadyError)
  expect(action).not.toHaveBeenCalled()
  /** 等待同一请求完成。 */
  const selected = slice(node)
  request.resolve(8)
  /** 已完成对象用于检查缓存身份。 */
  const first = await selected
  expect(first).toEqual({ count: 9 })
  expect(action).toHaveBeenCalledExactlyOnceWith(8)
  expect(val(node)).toBe(first)
  input.set(2)
  flush()
  expect(action).toHaveBeenCalledTimes(1)
  /** 上游仅触发新 sideEffect，不重跑 compute 或重建 Promise。 */
  const second = val(node)
  expect(second).toEqual({ count: 9 })
  expect(second).not.toBe(first)
  expect(action).toHaveBeenCalledTimes(2)
  expect(compute).toHaveBeenCalledTimes(1)
})

test.each(['State', 'State 数组'] as const)('直接 compute %s 持续交付最新值，sideEffect 仍按需执行', kind => {
  /** 测试中的订阅在结束后释放。 */
  const scope = createRoot(dispose => {
    /** 直接作为构造输入的来源。 */
    const first = createState(1)
    /** 数组中的第二项来源。 */
    const second = createState(2)
    /** 两种合法的直接 compute 形式。 */
    const input = kind === 'State' ? first : [first, second]
    /** 每次交付新对象以验证实际执行次数。 */
    const action = vi.fn((value: unknown) => ({ value }))
    /** 直接来源在每次消费时交付最新完成值。 */
    const node = createState(input, action)
    return { first, second, action, node, dispose }
  })
  try {
    val(scope.node)
    /** 首次执行所得的对象。 */
    const first = val(scope.node)
    expect(first).toEqual({ value: kind === 'State' ? 1 : [1, 2] })
    scope.first.set(100)
    flush()
    expect(scope.action).toHaveBeenCalledTimes(1)
    /** 来源变化只登记，读取才取得最新值并执行。 */
    const next = val(scope.node)
    expect(next).toEqual({ value: kind === 'State' ? 100 : [100, 2] })
    expect(next).not.toBe(first)
    expect(scope.action).toHaveBeenCalledTimes(2)
    if (kind === 'State 数组') {
      scope.second.set(200)
      flush()
      expect(val(scope.node)).toEqual({ value: [100, 200] })
      expect(scope.action).toHaveBeenCalledTimes(3)
    }
  } finally {
    scope.dispose()
  }
})


test('字段节点按需读取并复用身份，父替换后嵌套和数组字段持续更新', () => {
  /** 首读才执行的对象来源。 */
  const initialize = vi.fn(() => ({ field: { count: 1 }, items: ['甲', '乙'] }))

  /** 字段节点和父节点共用测试作用域。 */
  const scope = createRoot(dispose => {
    /** 声明时不消费对象来源。 */
    const data = createState(initialize)

    return { data, dispose }
  })
  try {
    /** 取字段节点不能提前读取父节点。 */
    const field = scope.data.field

    expect(field).toBe(scope.data.field)
    expect(isState(field)).toBe(true)
    expectTypeOf(field).toMatchTypeOf<State<{ count: number }>>()
    expect(initialize).not.toHaveBeenCalled()

    /** 同一次字段计算交付的对象。 */
    const first = val(field)

    expect(first).toEqual({ count: 1 })
    expect(val(field)).toBe(first)
    expect(initialize).toHaveBeenCalledTimes(1)

    /** 显式公开类型保留字段节点能力。 */
    const typed: State<ReturnType<typeof initialize>> = scope.data

    expectTypeOf(typed.field).toMatchTypeOf<State<{ count: number }>>()
    expect(val(typed.field.count)).toBe(1)
    expect(val(field.count)).toBe(1)
    expect(val(scope.data.items[0])).toBe('甲')
    expect(val(scope.data.items.length)).toBe(2)
    scope.data.set({ field: { count: 2 }, items: ['丙'] })
    expect(scope.data.field).toBe(field)
    expect(val(field.count)).toBe(2)
    expect(val(scope.data.items[0])).toBe('丙')
    expect(val(scope.data.items.length)).toBe(1)
    field.count.set(9)
    expect(val(field.count)).toBe(9)
    expect(val(scope.data).field.count).toBe(9)
  } finally {
    scope.dispose()
  }
})

test('未就绪对象可先取得字段节点，字段切片等待当前输入', async () => {
  /** 首次尚未完成的对象。 */
  const request = Promise.withResolvers<{ field: number | Promise<number> }>()

  /** 仅取得节点不会触发 NotReady。 */
  const data = createState(request.promise)

  /** 固定身份的字段节点。 */
  const field = data.field

  expectTypeOf(field).toMatchTypeOf<State<number>>()
  expect(isState(field)).toBe(true)
  expect(() => val(field)).toThrow(NotReadyError)

  /** 字段等待父节点的同一次请求。 */
  const selected = slice(field)

  request.resolve({ field: 2 })
  expect(await selected).toBe(2)
  expect(await field).toBe(2)
  data.set({ field: 3 })
  expect(val(field)).toBe(3)

  /** 字段自身也可以是尚未完成的异步值。 */
  const fieldRequest = Promise.withResolvers<number>()

  data.set({ field: fieldRequest.promise })

  /** 字段切片等待该字段的值，不要求父节点自身是 Promise。 */
  const fieldSelected = slice(field)

  fieldRequest.resolve(4)
  expect(await fieldSelected).toBe(4)
})

test('公开节点保持 State 协议与稳定方法，实例及插件成员优先于值字段', async () => {
  /** 插件接收的宿主应与调用方拿到的节点一致。 */
  let installed: unknown

  /** 与业务对象同名的插件成员。 */
  const plugin = defineStatePlugin({
    defaults: {},
    controller: () => ({}),
    exec: ({ state: node }: StatePluginContext<{ field: number; set: string; label: string }>) => {
      expectTypeOf(node.field).toMatchTypeOf<State<number>>()
      installed = node
      return { label: '插件成员' }
    },
  })

  /** 实例 set 和插件 label 均不能被业务字段遮蔽。 */
  const data = createState({ field: 1, set: '业务字段', label: '业务标签' }, { plugin: [plugin] })

  expect(installed).toBe(data)
  expect(data.label).toBe('插件成员')
  expect(typeof data.set).toBe('function')
  expect(data.set).toBe(data.set)
  expect(data.accessor).toBe(data._read)
  expect(isState(data)).toBe(true)
  expect(state(data)).toBe(data)
  expect(Reflect.get(data, Symbol.iterator)).toBeUndefined()

  /** 公开订阅仍只接收本地写入的惰性读端。 */
  const readers: Array<() => unknown> = []

  /** 正常实例调用保留接收者与链式返回。 */
  const subscription = data.subscribe(read => readers.push(read))

  try {
    expect(data.set({ field: 2, set: '另一个字段', label: '另一个标签' })).toBe(data)
    expect(readers).toHaveLength(1)
    expect(readers[0]()).toEqual({ field: 2, set: '另一个字段', label: '另一个标签' })
    expect(data.accessor()).toEqual(val(data))
    expect(await data).toEqual(val(data))
  } finally {
    subscription.unsubscribe()
  }
})

/** 验证 createState 的参数识别与构造取值契约。 */
import { expect, expectTypeOf, test, vi } from 'vitest'
import { NotReadyError, createRoot, createSignal, flush } from 'solid-js'
import type { State } from '../core'
import { createState } from './createState'
import { slice, val } from '../read'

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

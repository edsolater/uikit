/** 验证同源指令写入、输入声明形状与分阶段输出，不涉及具体组件。 */
import { createMemo } from '@/foundation'
import { expect, expectTypeOf, test, vi } from 'vitest'
import {
  createRoot,
  createState,
  flush,
  onCleanup,
  undefinedState,
  val,
  type Source,
} from '@/foundation'
import { createPropsController, type PropsDefinition } from './propDefinition'
import { createPropsDeclaration } from './propsDeclaration/shadowProps'
import { mergePivProps, pivPropAccumulation } from '../Piv/plugin/mergePivProps'

test.each(['source', 'tracked-value', 'untracked-value'] as const)(
  '输入控制直接交付完整累加字段，%s保留干预、清空和上游恢复',
  mode => {
    const { upstream, controlled, props, dispose } = createRoot(dispose => {
      type Props = {
        class?: Source<string | string[] | undefined>
        shadowProps?: { class: string }
      }
      const upstream = createState<string | undefined>('直接')
      const declaration = createPropsDeclaration<Props>(
        { class: upstream, shadowProps: { class: '补充' } },
        { accumulate: pivPropAccumulation },
      )
      const controlled = createPropsController(
        declaration.resolvedProps,
        { class: mode, shadowProps: 'only-through-prop' },
        { declaration },
      )
      declaration.connectSupplementalProps(controlled.props)
      const props = declaration.markUsedOnRead(controlled.props)
      return { upstream, controlled, props, dispose }
    })
    expect(val(props.class)).toEqual(['补充', '直接'])
    controlled.getPropState('class').set('干预')
    flush()
    expect(val(props.class)).toEqual(['补充', '干预'])
    controlled.getPropState('class').set(undefined)
    flush()
    expect(val(props.class)).toBe('补充')
    upstream.set('恢复')
    flush()
    expect(val(props.class)).toEqual(['补充', '恢复'])
    expect(controlled.readProp('class')).toEqual(['补充', '恢复'])
    dispose()
  },
)

test.each(['tracked-value', 'untracked-value'] as const)(
  '累加字段的%s遵守外层依赖收集协议',
  mode => {
    const { upstream, props, observed, dispose } = createRoot(dispose => {
      const upstream = createState('初始')
      const declaration = createPropsDeclaration(
        { class: upstream },
        { accumulate: pivPropAccumulation },
      )
      const controlled = createPropsController(
        declaration.resolvedProps,
        { class: mode },
        { declaration },
      )
      declaration.connectSupplementalProps(controlled.props)
      const props = declaration.markUsedOnRead(controlled.props)
      const observed = createMemo(() => props.class)
      return { upstream, props, observed, dispose }
    })
    expect(observed()).toBe('初始')
    upstream.set('更新')
    flush()
    expect(observed()).toBe(mode === 'untracked-value' ? '初始' : '更新')
    expect(props.class).toBe('更新')
    dispose()
  },
)

test('取得Source视图不提前读取输入，Controller首次指令仍在初始化后执行', () => {
  const read = vi.fn(() => 2)
  const { props, getPropState, dispose } = createRoot(dispose => ({
    ...createPropsController(
      {
        get count() {
          return read()
        },
      },
      { count: 'source' },
    ),
    dispose,
  }))
  const source = props.count
  expect(read).not.toHaveBeenCalled()
  getPropState('count').set(value => value + 1)
  flush()
  expect(val(source)).toBe(3)
  expect(read).toHaveBeenCalledOnce()
  dispose()
})

test('初始缺省使用同一工厂，之后新增外部字段不接管该来源', () => {
  const current = createState<{ count?: Source<number | undefined> }>({})
  const fallback = createState<number | undefined>(3)
  const factory = vi.fn(() => fallback)
  const { props, dispose } = createRoot(dispose => ({
    ...createPropsController(
      new Proxy(
        {},
        {
          has: (_, key) => key in val(current),
          get: (_, key) => Reflect.get(val(current), key),
        },
      ) as { count?: Source<number | undefined> },
      { count: 'source' },
      { defaultSources: { count: factory } },
    ),
    dispose,
  }))
  expect(val(props.count)).toBe(3)
  current.set({ count: 9 })
  flush()
  expect(val(props.count)).toBe(3)
  current.set({ count: undefined })
  flush()
  expect(val(props.count)).toBe(3)
  current.set({})
  flush()
  expect(val(props.count)).toBe(3)
  fallback.set(5)
  flush()
  expect(val(props.count)).toBe(5)
  expect(factory).toHaveBeenCalledOnce()
  dispose()
})

test('实例创建后新增缺省工厂不产生可写字段，也不参与核心读取', () => {
  const defaults: { count?: () => number } = {}
  const { props, getPropState, dispose } = createRoot(dispose => ({
    ...createPropsController({} as { count?: number }, { count: 'tracked-value' }, { defaultSources: defaults }),
    dispose,
  }))
  try {
    const missing = getPropState('count')
    defaults.count = vi.fn(() => 42)
    expect(getPropState('count')).toBe(missing)
    expect(missing).toBe(undefinedState)
    expect(() => missing.set(1)).toThrow(TypeError)
    expect('count' in props).toBe(false)
    expect(Object.keys(props)).toEqual([])
    expect(props.count).toBeUndefined()
    expect(defaults.count).not.toHaveBeenCalled()
  } finally {
    dispose()
  }
})

test('上游列出已被认领的字段时，组件的缺省声明只枚举一次', () => {
  const input = new Proxy<{ size?: number }>({}, {
    ownKeys: () => ['size'],
    has: () => false,
  })
  const { props, getPropState, dispose } = createRoot(dispose => ({
    ...createPropsController(input, { size: 'tracked-value' }, { defaultSources: { size: () => 2 } }),
    dispose,
  }))
  try {
    expect(Object.keys(props)).toEqual(['size'])
    expect(props.size).toBe(2)
    getPropState('size').set(3)
    expect(props.size).toBe(3)
  } finally {
    dispose()
  }
})

test('透传视图跟随函数来源，拒绝写入时不会调用函数或更新器', () => {
  const first = vi.fn()
  const next = vi.fn()
  const receiver = createState(() => first)
  const { props, getPropState, readProp, dispose } = createRoot(dispose => ({
    ...createPropsController(
      {
        get ref() {
          return val(receiver)
        },
        payload: receiver,
        count: 0,
      },
      {
        ref: 'only-through-prop',
        payload: 'only-through-prop',
        count: 'tracked-value',
      },
    ),
    dispose,
  }))
  expectTypeOf(readProp('payload')).toEqualTypeOf<typeof receiver>()
  expect(readProp('payload')).toBe(receiver)
  expect(readProp('ref')).toBe(first)
  expect(props.ref).toBe(first)
  expect('ref' in props).toBe(true)
  const ref = getPropState('ref')
  const payload = getPropState('payload')
  const watched = createRoot(dispose => ({ current: createMemo(() => val(ref)), dispose }))
  const write = vi.fn(() => next)
  expect(getPropState('ref')).toBe(ref)
  expect(() => ref.set(write)).toThrow(TypeError)
  expect(write).not.toHaveBeenCalled()
  expect(val(ref)).toBe(first)
  expect(watched.current()).toBe(first)
  expect(val(payload)).toBe(first)
  receiver.set(() => next)
  flush()
  expect(props.ref).toBe(next)
  expect(val(ref)).toBe(next)
  expect(watched.current()).toBe(next)
  expect(val(payload)).toBe(next)
  expect(first).not.toHaveBeenCalled()
  expect(next).not.toHaveBeenCalled()
  watched.dispose()
  dispose()
})

test('查询等待中的字段不求值；缺席字段共用只读缺值，子字段写入也不修改上游', async () => {
  const request = Promise.withResolvers<string>()
  const read = vi.fn(() => request.promise)
  const record = { text: '原文' }
  type Props = { title: Source<string>; info: typeof record; absent?: string }
  const { getPropState, props, dispose } = createRoot(dispose => ({
    ...createPropsController<Props, PropsDefinition<Props>>(
      { get title() { return read() }, info: record },
      { title: 'source', info: 'only-through-prop', absent: 'source' },
    ),
    dispose,
  }))
  const title = getPropState('title')
  expect(getPropState('title')).toBe(title)
  expect(read).not.toHaveBeenCalled()
  expect(() => val(title)).toThrow()
  request.resolve('已完成')
  expect(await title).toBe('已完成')
  expect(getPropState('absent')).toBe(undefinedState)
  expect(val(getPropState('absent'))).toBeUndefined()
  expect(() => getPropState('absent').set('写入')).toThrow(TypeError)
  expect('absent' in props).toBe(false)
  expect(() => getPropState('info').text.set('改写')).toThrow(TypeError)
  expect(record.text).toBe('原文')
  dispose()
})

test('先写未消费的视图会连接原来源，下一次上游变化继续传入', () => {
  const upstream = createState(1)
  const { props, getPropState, dispose } = createRoot(dispose => ({
    ...createPropsController({ count: upstream }, { count: 'source' }),
    dispose,
  }))
  const count = getPropState('count')
  count.set(7)
  expect(val(count)).toBe(7)
  expect(val(upstream)).toBe(1)
  upstream.set(2)
  flush()
  expect(props.count).toBe(count)
  expect(val(count)).toBe(2)
  dispose()
})

test('未完成的初始来源允许直接覆盖，旧 Promise 完成后仍保留本地值', async () => {
  const pending = Promise.withResolvers<number>()
  const upstream = createState(pending.promise)
  const { getPropState, dispose } = createRoot(dispose => ({
    ...createPropsController({ count: upstream }, { count: 'source' }),
    dispose,
  }))
  try {
    const count = getPropState('count')
    count.set(3)
    expect(val(count)).toBe(3)
    pending.resolve(1)
    expect(await upstream).toBe(1)
    expect(val(count)).toBe(3)
    upstream.set(4)
    flush()
    expect(val(count)).toBe(4)
  } finally {
    pending.resolve(1)
    dispose()
  }
})

test('查询不执行失败的 getter，透传写入先拒绝，可写字段的首次连接保留业务错误', () => {
  const error = new Error('读取声明失败')
  const read = vi.fn((): number => { throw error })
  const { getPropState, dispose } = createRoot(dispose => ({
    ...createPropsController(
      { get count() { return read() }, get label() { return read() } },
      { count: 'source', label: 'only-through-prop' },
    ),
    dispose,
  }))
  try {
    const count = getPropState('count')
    const label = getPropState('label')
    expect(() => label.set(3)).toThrow(TypeError)
    expect(read).not.toHaveBeenCalled()
    expect(() => count.set(3)).toThrow(expect.objectContaining({ cause: error }))
    expect(read).toHaveBeenCalledOnce()
  } finally {
    dispose()
  }
})

test('已声明空值可被指令更新，未读字段保持惰性', () => {
  let reads = 0
  const raw: { active?: Source<boolean | undefined>; hidden?: string } = {
    active: undefined,
    get hidden(): string {
      reads++
      throw new Error('不应读取')
    },
  }
  const { props, getPropState, dispose } = createRoot(dispose => ({
    ...createPropsController(raw, {
      active: 'source',
      hidden: 'tracked-value',
    }),
    dispose,
  }))
  expect('active' in props).toBe(true)
  getPropState('active').set(true)
  flush()
  expect(val(props.active)).toBe(true)
  expect(raw.active).toBeUndefined()
  expect(reads).toBe(0)
  dispose()
})

test('指令修改计算来源后仍跟随原生依赖更新，回调保存函数身份', () => {
  const source = createState(1)
  const first = () => 1
  const second = () => 2
  const { props, getPropState, dispose } = createRoot(dispose => ({
    ...createPropsController(
      { count: source, callback: first },
      {
        count: 'source',
        callback: 'tracked-value',
      },
    ),
    dispose,
  }))
  expect(val(props.count)).toBe(1)
  expect(props.callback).toBe(first)
  getPropState('count').set(7)
  flush()
  expect(val(props.count)).toBe(7)
  source.set(2)
  flush()
  expect(val(props.count)).toBe(2)
  getPropState('callback').set(() => second)
  flush()
  expect(props.callback).toBe(second)
  dispose()
})

test('首次消费缺省来源时构建工厂，输出投影不改变输入视图', () => {
  const raw: {
    group?: Source<string | undefined>
    candidate?: Source<boolean | undefined>
  } = { candidate: false }
  const { props, getPropState, input, source, dispose } = createRoot(dispose => {
    let input!: {
      group?: Source<string | undefined>
      candidate?: Source<boolean | undefined>
    }
    const { props, getPropState } = createPropsController(
      raw,
      { group: 'source', candidate: 'source' },
      {
        defaultSources: {
          group(original) {
            input = original
            return createState(() =>
              val(original.candidate) ? '选中' : undefined,
            )
          },
        },
        omit: key => key === 'candidate',
      },
    )
    const source = props.group
    expect(input).toBeUndefined()
    expect(val(source)).toBeUndefined()
    return { props, getPropState, input, source, dispose }
  })
  expect(props.group).toBe(source)
  expect('group' in input).toBe(false)
  expect('group' in props).toBe(true)
  expect('candidate' in props).toBe(false)
  expect(Object.keys(props)).toEqual(['group'])
  getPropState('candidate').set(true)
  flush()
  expect(val(props.group)).toBe('选中')
  getPropState('group').set(undefined)
  flush()
  expect(val(props.group)).toBeUndefined()
  expect('group' in input).toBe(false)
  dispose()
})

test('显式undefined不被默认来源覆盖，额外属性与冻结输入可读取和展开', () => {
  const raw = Object.freeze({
    label: undefined as string | undefined,
    extra: '原样',
  })
  const fallback = vi.fn(() => '默认')
  const dispose = createRoot(dispose => {
    const { props } = createPropsController(
      raw,
      { label: 'untracked-value', extra: 'tracked-value' },
      {
        defaultSources: { label: fallback },
      },
    )
    expect(props.label).toBeUndefined()
    expect(fallback).not.toHaveBeenCalled()
    expect({ ...props }).toEqual({ label: undefined, extra: '原样' })
    const inherited = createPropsController(
      Object.create({ label: undefined }) as { label?: string },
      { label: 'untracked-value' },
      { defaultSources: { label: fallback } },
    ).props
    expect('label' in inherited).toBe(true)
    expect(Object.hasOwn(inherited, 'label')).toBe(false)
    expect({ ...inherited }).toEqual({})
    expect(inherited.label).toBeUndefined()
    expect(fallback).not.toHaveBeenCalled()
    return dispose
  })
  dispose()
})

test('默认工厂捕获另一缺省字段的同一Source，首次写入及后续变化不断流', () => {
  type Props = { label?: Source<string>; count?: Source<number> }
  const countSource = vi.fn(() => 1)
  const { props, getPropState, dispose } = createRoot(dispose => ({
    ...createPropsController(
      {} as Props,
      { label: 'source', count: 'source' },
      {
        defaultSources: {
          count: countSource,
          label(input) {
            const source = input.count
            return createState(() => `数量${val(source)}`)
          },
        },
      },
    ),
    dispose,
  }))
  expect(val(props.label)).toBe('数量1')
  expect(props.count).toBe(getPropState('count'))
  getPropState('count').set(3)
  flush()
  expect(val(props.label)).toBe('数量3')
  expect(countSource).toHaveBeenCalledOnce()
  dispose()
})

test('首次从短命作用域读取的字段仍由输入控制原作用域释放', () => {
  const cleanup = vi.fn()
  const { props, getPropState, dispose } = createRoot(dispose => ({
    ...createPropsController(
      {} as { label?: Source<string> },
      { label: 'source' },
      {
        defaultSources: {
          label() {
            onCleanup(cleanup)
            return '初始'
          },
        },
      },
    ),
    dispose,
  }))
  const disposeReader = createRoot(dispose => {
    props.label
    return dispose
  })
  disposeReader()
  expect(cleanup).not.toHaveBeenCalled()
  getPropState('label').set('运行时')
  flush()
  expect(val(props.label)).toBe('运行时')
  dispose()
  expect(cleanup).toHaveBeenCalledOnce()
})

test.each([undefined, 'source', 'tracked-value', 'untracked-value'] as const)(
  '跨层 class 合并跳过空声明并保留各层类名，模式=%s',
  mode =>
    createRoot(dispose => {
      for (const directValue of [undefined, '保留']) {
        const declaration = createPropsDeclaration(
          { class: directValue, shadowProps: { class: undefined } },
          { accumulate: pivPropAccumulation },
        )
        const controlled = mode
          ? createPropsController(
              declaration.resolvedProps,
              { class: mode, shadowProps: 'only-through-prop' },
              { declaration },
            )
          : undefined
        if (controlled) declaration.connectSupplementalProps(controlled.props)
        const upper = declaration.markUsedOnRead(
          controlled?.props ?? declaration.resolvedProps,
        )
        let lowerReads = 0
        const lower = mergePivProps({
          shadowProps: [
            {
              get class() {
                lowerReads++
                return '补充'
              },
            },
            upper,
          ],
        })
        const classes = [val(lower.class)].flat().filter(name => name !== undefined)
        expect(classes).toEqual(directValue ? ['补充', directValue] : ['补充'])
        expect(lowerReads).toBe(1)
      }
      dispose()
    }),
)

test.each([undefined, 'source', 'tracked-value', 'untracked-value'] as const)(
  '上层 Source 当前为 undefined 不截断低优先级来源，模式=%s',
  mode =>
    createRoot(dispose => {
      const declaration = createPropsDeclaration(
        { class: createState<string | undefined>(undefined) },
        { accumulate: pivPropAccumulation },
      )
      const controlled = mode
        ? createPropsController(
            declaration.resolvedProps,
            { class: mode },
            { declaration },
          )
        : undefined
      const upper = declaration.markUsedOnRead(
        controlled?.props ?? declaration.resolvedProps,
      )
      const lower = mergePivProps({
        shadowProps: [{ class: '仍然可用' }, upper],
      })
      expect([val(lower.class)].flat()).toContain('仍然可用')
      dispose()
    }),
)

test('各层 class 独立响应 Controller 修改及上游恢复，Marker 借读不抢占字段', () => {
  const { upstream, controlled, upper, lower, dispose } = createRoot(
    dispose => {
      const upstream = createState<string | undefined>('直接')
      const declaration = createPropsDeclaration(
        {
          class: upstream,
          shadowProps: { class: '内部' as string | undefined },
        },
        { accumulate: pivPropAccumulation },
      )
      const controlled = createPropsController(
        declaration.resolvedProps,
        { class: 'source', shadowProps: 'tracked-value' },
        { declaration },
      )
      declaration.connectSupplementalProps(controlled.props)
      const upper = declaration.markUsedOnRead(controlled.props)
      expect(controlled.readProp('class')).toEqual(['内部', '直接'])
      const lower = mergePivProps({ shadowProps: [{ class: '外部' }, upper] })
      return { upstream, controlled, upper, lower, dispose }
    },
  )
  expect(val(lower.class)).toEqual(['外部', '内部', '直接'])
  controlled.getPropState('shadowProps').set({ class: undefined })
  flush()
  expect(val(lower.class)).toEqual(['外部', '直接'])
  controlled.getPropState('class').set(undefined)
  flush()
  expect([val(lower.class)].flat().filter(name => name !== undefined)).toEqual(['外部'])
  upstream.set('恢复')
  flush()
  expect(val(lower.class)).toEqual(['外部', '恢复'])
  expect(upper.class).toBeUndefined()
  dispose()
})

test('已处理视图保留字段转换和嵌套读取，不把 label 的屏障混给 class', () =>
  createRoot(dispose => {
    const declaration = createPropsDeclaration(
      { class: '原值', label: undefined },
      { accumulate: pivPropAccumulation },
    )
    const view = {
      get class() {
        const value = declaration.resolvedProps.class
        declaration.resolvedProps.label
        return `${value}-转换`
      },
      get label() {
        return declaration.resolvedProps.label
      },
    }
    const upper = declaration.markUsedOnRead(view)
    const lower = mergePivProps({
      shadowProps: [{ class: '保留', label: '屏蔽' }, upper],
    })
    expect(val(lower.class)).toEqual(['保留', '原值-转换'])
    expect(val(lower.label)).toBeUndefined()
    dispose()
  }))

test('取得跨层稳定 Source 不求值上游 Source', () =>
  createRoot(dispose => {
    const read = vi.fn(() => undefined)
    const upstream = createState(read)
    const parent = createPropsDeclaration(
      { class: upstream },
      { accumulate: pivPropAccumulation },
    )
    const parentControl = createPropsController(
      parent.resolvedProps,
      { class: 'source' },
      { declaration: parent },
    )
    const upper = parent.markUsedOnRead(parentControl.props)
    const child = createPropsDeclaration<{
      class?: Source<string | string[] | undefined>
      shadowProps: object[]
    }>(
      { shadowProps: [{ class: '低' }, upper] },
      { accumulate: pivPropAccumulation },
    )
    const childControl = createPropsController(
      child.resolvedProps,
      { shadowProps: 'only-through-prop', class: 'source' },
      { declaration: child },
    )
    const lower = child.markUsedOnRead(childControl.props)
    const captured = Reflect.get(lower, 'class')
    expect(read).not.toHaveBeenCalled()
    expect(val(captured)).toBe('低')
    expect(read).toHaveBeenCalledTimes(1)
    dispose()
  }))

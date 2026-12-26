/** 验证共享声明在正常层间交接中的消费权，不验证任意原对象访问隔离。 */
import { describe, expect, expectTypeOf, test } from 'vitest'
import { createRoot, flush } from 'solid-js'
import { isPromiseResultProxy } from '@edsolater/fnkit'
import { createState, onCleanup, val, type State } from '@/foundation'
import { createKitProps } from '../kit/createKitProps'
import { createPropsDeclaration, hasPropDeclaration, readTerminalProps } from './shadowProps'
import type { UseInput } from './plugins'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { createInactivePlugin } from '../../plugins/tools/createInactivePlugin'
import { createPropsController } from '../createPropsController'
import { pivPropAccumulation } from '../../Piv/plugin/mergePivProps'

describe('use 共享最终 Props', () => {
  const supply = createInactivePlugin<{ value: string }, {}, { value: string }>({
    name: '补充值',
    pluginCore({ pluginOptions, addProps }) {
      addProps({ value: pluginOptions.value })
      return {}
    },
  })

  test('Kit 重连不重建，嵌套函数按位置共享 Promise 代理并借读后项的值', async () => {
    const seen: PromiseLike<object>[] = []
    let value!: State<string>
    const borrow: UseInput = props => {
      seen.push(props)
      value = props.value
      return configPlugin(supply, { value: '前项' })
    }
    const nested = createInactivePlugin({
      name: '嵌套能力',
      pluginCore({ addProps }) {
        addProps({ use: borrow })
        return {}
      },
    })
    const { dispose, props } = createRoot(dispose => ({
      dispose,
      ...createKitProps({
        label: '示例',
        use: [borrow, [configPlugin(nested), borrow], () => () => [configPlugin(supply, { value: '后项' })]],
        shadowProps: { use: borrow },
      }, {}),
    }))
    try {
      expect(seen).toHaveLength(4)
      expect(new Set(seen).size).toBe(1)
      expect(isPromiseResultProxy(seen[0])).toBe(true)
      const view = await seen[0]
      expect(val(Reflect.get(view, 'value'))).toBe('后项')
      expect(await value).toBe('后项')
      const child = createPropsDeclaration({ shadowProps: props }).markUsedOnRead()
      expect(val(Reflect.get(child, 'value'))).toBe('后项')
      expect(seen).toHaveLength(4)
    } finally { dispose() }
  })

  test('直接 Piv 的同名字段和数组跟随来源替换，两实例独立且借读不认领', async () => {
    const seen: PromiseLike<object>[] = []
    const values: State<number>[] = []
    const borrow: UseInput = props => {
      seen.push(props)
      values.push(props.set.items[0])
      return configPlugin(supply, { value: '默认' })
    }
    const { dispose, upstream, source, other } = createRoot(dispose => {
      const source = createState({ items: [1] })
      const other = createState({ items: [2] })
      const upstream = createPropsDeclaration({ set: source }).markUsedOnRead()
      readTerminalProps({ shadowProps: upstream, use: borrow }, pivPropAccumulation)
      readTerminalProps({ set: other, use: borrow }, pivPropAccumulation)
      return { dispose, upstream, source, other }
    })
    try {
      expect(seen[0]).not.toBe(seen[1])
      expect(await values[0]).toBe(1)
      expect(await values[1]).toBe(2)
      source.set({ items: [3] })
      other.set({ items: [4] })
      flush()
      expect(val(values[0])).toBe(3)
      expect(val(values[1])).toBe(4)
      expect(upstream.set).toBe(source)
    } finally { dispose() }
  })

  test('混排数组替换第一项时，第二个相同函数保留自己的配置', () => {
    const cleaned: number[] = []
    let builds = 0
    const factory = () => {
      const id = ++builds
      onCleanup(() => { cleaned.push(id) })
      return configPlugin(supply, { value: String(id) })
    }
    const { dispose, input, props } = createRoot(dispose => {
      const input = createState<UseInput[]>([factory, factory])
      const props = createPropsDeclaration({ use: input }).markUsedOnRead()
      return { dispose, input, props }
    })
    expect(Reflect.get(props, 'value')).toBe('2')
    input.set([configPlugin(supply, { value: '普通项' }), factory])
    flush()
    expect(Reflect.get(props, 'value')).toBe('2')
    expect(cleaned).toEqual([1])
    dispose()
    expect(cleaned).toEqual([1, 2])
  })

  test('同位置替换配置后释放旧作用域，卸载只清理仍生效的配置', () => {
    const cleaned: string[] = []
    const make = (value: string): UseInput => () => {
      onCleanup(() => { cleaned.push(value) })
      return configPlugin(supply, { value })
    }
    const { dispose, input, props } = createRoot(dispose => {
      const input = createState(() => make('甲'))
      const props = createPropsDeclaration({ use: input }).markUsedOnRead()
      return { dispose, input, props }
    })
    expect(Reflect.get(props, 'value')).toBe('甲')
    input.set(() => make('乙'))
    flush()
    expect(Reflect.get(props, 'value')).toBe('乙')
    expect(cleaned).toEqual(['甲'])
    dispose()
    expect(cleaned).toEqual(['甲', '乙'])
  })
})

describe('逐层声明消费', () => {
  test('已声明来源保持身份与惰性，允许替换记录和清空值', () => {
    let reads = 0
    const scope = createRoot(dispose => {
      const supplied = createState<Record<string, unknown>>({ value: undefined })
      const declaration = createPropsDeclaration({
        get shadowProps() { return val(supplied) },
      }, { needsSource: key => key === 'value' }).markUsedOnRead()
      const source = Reflect.get(declaration, 'value')
      return { supplied, declaration, source, dispose }
    })
    try {
      expect(Reflect.get(scope.declaration, 'value')).toBe(scope.source)
      expect(val(scope.source)).toBeUndefined()
      scope.supplied.set({ get value() { reads++; return '初值' } })
      flush()
      expect(reads).toBe(0)
      expect(val(scope.source)).toBe('初值')
      scope.supplied.set({ value: '替换值' })
      flush()
      expect(Reflect.get(scope.declaration, 'value')).toBe(scope.source)
      expect(val(scope.source)).toBe('替换值')
      scope.supplied.set({ value: undefined })
      flush()
      expect(val(scope.source)).toBeUndefined()
      expect('value' in scope.declaration).toBe(true)
    } finally { scope.dispose() }
  })

  test('普通来源延迟求值仍遵守跨层认领，函数字段保持数据身份', () =>
    createRoot(dispose => {
      let calls = 0
      const callback = () => ++calls
      const parent = createPropsDeclaration({ value: callback }, {
        needsSource: key => key === 'value',
      }).markUsedOnRead()
      const child = createPropsDeclaration({ shadowProps: parent }, {
        needsSource: key => key === 'value',
      }).markUsedOnRead()
      const source = Reflect.get(child, 'value')
      expect(Reflect.get(child, 'value')).toBe(source)
      expect(parent.value).toBeUndefined()
      expect(val(source)).toBe(callback)
      expect(calls).toBe(0)
      dispose()
    }))

  test('输入声明查询区分本层Controller写入，上层交付后仍是下层输入', () => {
    const { props, directed, dispose } = createRoot(dispose => {
      const declaration = createPropsDeclaration<{ disabled?: boolean }>({})
      const directed = createPropsController(declaration.resolvedProps, { defaultSources: { disabled: () => false } })
      declaration.connectSupplementalProps(directed.props)
      const props = declaration.markUsedOnRead(directed.props)
      return { props, directed, dispose }
    })
    directed.getPropState('disabled').set(true)
    flush()
    expect('disabled' in props).toBe(true)
    expect(hasPropDeclaration(props, 'disabled')).toBe(false)
    createRoot(dispose => {
      const child = createPropsDeclaration({
        shadowProps: props,
      }).markUsedOnRead()
      expect(hasPropDeclaration(child, 'disabled')).toBe(true)
      expect(hasPropDeclaration({ disabled: undefined }, 'disabled')).toBe(true)
      dispose()
    })
    dispose()
  })
  test('独立工具的显式 Props 泛型自动获得 shadowProps 与 use 入口', () =>
    createRoot(dispose => {
      type Props = { disabled?: boolean }
      const capability_ = configPlugin(createInactivePlugin<{}, {}, Props>({
        name: '类型化业务能力',
        pluginCore({ addProps }) {
          addProps({ disabled: true })
          return {}
        },
      }))
      const props = createPropsDeclaration<Props>({
        shadowProps: { disabled: false },
        use: capability_,
      }).markUsedOnRead()
      expectTypeOf(props.disabled).toEqualTypeOf<boolean | undefined>()
      expect(props.disabled).toBe(true)
      dispose()
    }))
  test('本层重复读取保留，低优先级同名不复活，显式再交付形成新声明', () =>
    createRoot(dispose => {
      const parent = createPropsDeclaration({
        value: undefined,
        shadowProps: { value: '补充值' },
      }).markUsedOnRead()
      expect(parent.value).toBeUndefined()
      expect(parent.value).toBeUndefined()
      const child = createPropsDeclaration({
        shadowProps: parent,
      }).markUsedOnRead()
      expect('value' in child).toBe(false)
      expect(Reflect.get(child, 'value')).toBeUndefined()
      const explicit = createPropsDeclaration({
        value: parent.value,
        shadowProps: parent,
      }).markUsedOnRead()
      expect('value' in explicit).toBe(true)
      expect(explicit.value).toBeUndefined()
      dispose()
    }))

  test('子层先认领时父层不能再认领，同层重复取得同一 Source 且不提前求值', () =>
    createRoot(dispose => {
      let reads = 0
      const source = () => ++reads
      const parent = createPropsDeclaration({ value: source }).markUsedOnRead()
      const child = createPropsDeclaration({
        shadowProps: parent,
      }).markUsedOnRead()
      expect(Reflect.get(child, 'value')).toBe(source)
      expect(reads).toBe(0)
      expect(parent.value).toBeUndefined()
      expect('value' in parent).toBe(false)
      expect(Reflect.get(child, 'value')()).toBe(1)
      expect(Reflect.get(child, 'value')()).toBe(2)
      dispose()
    }))

  test('补充记录替换只交付初始字段，不提前读取未消费 getter', () => {
    let unusedReads = 0
    const { declaration, child, dispose } = createRoot(dispose => {
      const declaration = createState<object>({ value: '初值' })
      const parent = createPropsDeclaration({
        get shadowProps() {
          return val(declaration)
        },
        get unused() {
          unusedReads++
          return '未用'
        },
      }).markUsedOnRead()
      const child = createPropsDeclaration({
        shadowProps: parent,
      }).markUsedOnRead()
      return { declaration, child, dispose }
    })
    expect('value' in child).toBe(true)
    expect(Reflect.get(child, 'value')).toBe('初值')
    declaration.set({ value: '新值', added: true })
    flush()
    expect(Reflect.get(child, 'value')).toBe('新值')
    expect(Reflect.get(child, 'added')).toBeUndefined()
    declaration.set({ value: undefined })
    flush()
    expect('value' in child).toBe(true)
    expect(Reflect.get(child, 'value')).toBeUndefined()
    expect(unusedReads).toBe(0)
    dispose()
  })

  test('相同原始数据在独立实例中各自认领，不修改原始对象', () =>
    createRoot(dispose => {
      const input = { value: '共享' }
      const first = createPropsDeclaration(input).markUsedOnRead()
      const second = createPropsDeclaration(input).markUsedOnRead()
      expect(first.value).toBe('共享')
      expect(second.value).toBe('共享')
      expect(input.value).toBe('共享')
      dispose()
    }))

  test('显式覆盖不夺走未参与读取的上游声明', () =>
    createRoot(dispose => {
      const parent = createPropsDeclaration({ disabled: true }).markUsedOnRead()
      const child = createPropsDeclaration({
        disabled: false,
        shadowProps: parent,
      }).markUsedOnRead()
      expect(child.disabled).toBe(false)
      expect(parent.disabled).toBe(true)
      const grandchild = createPropsDeclaration({
        shadowProps: child,
      }).markUsedOnRead()
      expect('disabled' in grandchild).toBe(false)
      dispose()
    }))

  test('三层内部探测不认领上游字段', () =>
    createRoot(dispose => {
      const first = createPropsDeclaration({ value: true }).markUsedOnRead()
      const middle = createPropsDeclaration({
        shadowProps: first,
      }).markUsedOnRead()
      const last = createPropsDeclaration({ shadowProps: middle })
      expect(Reflect.get(last.resolvedProps, 'value')).toBe(true)
      expect(first.value).toBe(true)
      expect(Reflect.get(middle, 'value')).toBeUndefined()
      dispose()
    }))

  test('三层从高优先级上游认领，不误取尚未参与的低优先级上游', () =>
    createRoot(dispose => {
      const high = createPropsDeclaration({
        value: '高优先级',
      }).markUsedOnRead()
      const low = createPropsDeclaration({ value: '低优先级' }).markUsedOnRead()
      const middle = createPropsDeclaration({
        shadowProps: [low, high],
      }).markUsedOnRead()
      const last = createPropsDeclaration({
        shadowProps: middle,
      }).markUsedOnRead()
      expect(Reflect.get(last, 'value')).toBe('高优先级')
      expect(Reflect.get(last, 'value')).toBe('高优先级')
      expect(high.value).toBeUndefined()
      expect(low.value).toBe('低优先级')
      dispose()
    }))

  test('三层受控惰性 State 在取得时认领来源，延迟求值仍能使用自己的声明', () =>
    createRoot(dispose => {
      const first = createPropsDeclaration({ value: '来源' }).markUsedOnRead()
      const middleDeclaration = createPropsDeclaration<{
        value?: string
        shadowProps: typeof first
      }>({ shadowProps: first })
      const controlled = createPropsController(
        middleDeclaration.resolvedProps)
      middleDeclaration.connectSupplementalProps(controlled.props)
      const middle = middleDeclaration.markUsedOnRead(controlled.props)
      const last = createPropsDeclaration({
        shadowProps: middle,
      }).markUsedOnRead()
      const source = Reflect.get(last, 'value')
      expect(first.value).toBeUndefined()
      expect(Reflect.get(middle, 'value')).toBeUndefined()
      expect(val(source)).toBe('来源')
      dispose()
    }))

  test('本层 class 为空时继续读取并认领上游类名', () =>
    createRoot(dispose => {
      let reads = 0
      const parent = createPropsDeclaration(
        {
          get class() {
            reads++
            return '上游'
          },
        },
        {
          accumulate: pivPropAccumulation,
        },
      ).markUsedOnRead()
      const child = createPropsDeclaration(
        { class: undefined, shadowProps: parent },
        {
          accumulate: pivPropAccumulation,
        },
      ).markUsedOnRead()
      expect(child.class).toBe('上游')
      expect(reads).toBe(1)
      expect(parent.class).toBeUndefined()
      dispose()
    }))

  test('当前层逐项接入全部Plugin，字段交接不再次展开上层Plugin', () =>
    createRoot(dispose => {
      let builds = 0
      const capability_ = configPlugin(createInactivePlugin({
        name: '声明测试',
        pluginCore({ addProps }) {
          builds++
          addProps({ class: '能力声明' })
          return {}
        },
      }))
      const other_ = configPlugin(createInactivePlugin({
        name: '剩余能力',
        pluginCore({ addProps }) {
          addProps({ id: '剩余' })
          return {}
        },
      }))
      const parent = createPropsDeclaration({
        use: [capability_, other_],
      }).markUsedOnRead()
      const child = createPropsDeclaration({
        shadowProps: parent,
      }).markUsedOnRead()
      expect(Reflect.get(child, 'class')).toBe('能力声明')
      expect(Reflect.get(child, 'id')).toBe('剩余')
      expect('use' in child).toBe(false)
      expect(builds).toBe(1)
      dispose()
    }))
})

test('消费包装不更换补充来源，显式连接才接入处理后的动态容器', () => {
  createRoot(dispose => {
    for (const connect of [false, true]) {
      const declaration = createPropsDeclaration({ shadowProps: { value: 1 } })
      let containerReads = 0
      let valueReads = 0
      const processedProps = {
        get shadowProps() {
          containerReads++
          return {
            get value() {
              valueReads++
              return 2
            },
          }
        },
        get value() {
          return (declaration.resolvedProps as { value?: number }).value
        },
      }
      if (connect) declaration.connectSupplementalProps(processedProps)
      const props = declaration.markUsedOnRead(processedProps)
      expect(containerReads).toBe(connect ? 1 : 0)
      expect(valueReads).toBe(0)
      expect(props.value).toBe(connect ? 2 : 1)
    }
    dispose()
  })
})

/** 验证核心已经消费输入后，Controller 仍可接管同一字段。 */
import { children, createComponent, createContext, createMemo, createRoot, createState, flush, useContext, val, type Source } from '@/foundation'
import { expect, test } from 'vitest'
import { prepareComponentProps } from './prepareComponentProps'

test('无需在创建时选择输入控制，晚取得的字段更新已经订阅的核心输入', () => {
  type Props = { value: Source<string>; count: Source<number>; label?: string }
  const value = createState('起始值')
  const count = createState(1)
  const { captured, observed, getPropState, dispose } = createRoot(dispose => {
    const { props, getPropState } = prepareComponentProps<Props, {
      value: 'source'
      count: 'tracked-value'
      label: 'source'
    }>({ value, count }, {
      propDefinition: { value: 'source', count: 'tracked-value', label: 'source' },
    })
    const captured = props.value
    const observed = createMemo(() => [val(captured), props.count])
    return { captured, observed, getPropState, dispose }
  })

  try {
    expect(observed()).toEqual(['起始值', 1])

    const valueControl = getPropState('value')
    const countControl = getPropState('count')
    expect(valueControl).toBe(captured)
    valueControl.set('实例覆盖')
    countControl.set(2)
    flush()

    expect(observed()).toEqual(['实例覆盖', 2])
    expect(val(value)).toBe('起始值')
    expect(val(count)).toBe(1)

    value.set('后续上游值')
    count.set(3)
    flush()
    expect(observed()).toEqual(['后续上游值', 3])
  } finally {
    dispose()
  }
})

test('普通 JSX 子内容在实际出口取得组件内部的上下文', () => {
  type Props = { children: string; label?: string }
  const LocalContext = createContext('外部')
  const value = createRoot(dispose => {
    const { props } = prepareComponentProps<Props, { children: 'tracked-value'; label: 'source' }>({
      get children() { return useContext(LocalContext) },
    }, { propDefinition: { children: 'tracked-value', label: 'source' } })

    const outlet = children(() => createComponent(LocalContext, {
      value: '内部',
      get children() { return props.children },
    }))
    try {
      return outlet()
    } finally {
      dispose()
    }
  })

  expect(value).toBe('内部')
})

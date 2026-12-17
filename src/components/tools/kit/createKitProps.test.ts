/** 验证核心已经消费输入后，Controller 仍可接管同一字段。 */
import { children, createComponent, createContext, createMemo, createRoot, createState, flush, useContext, val, type Source } from '@/foundation'
import { expect, test } from 'vitest'
import { createKitProps } from './createKitProps'

test('同一个子内容字段在出口重新挂载时使用新上下文', () => {
  const context = createContext('外部')
  const { props, dispose } = createRoot(dispose => ({
    ...createKitProps({ get children() { return useContext(context) }, label: undefined }, {}),
    dispose,
  }))
  const mount = (value: string) => createRoot(end => {
    const result = children(() => createComponent(context, {
      value,
      get children() { return val(props.children) },
    }))
    try { return result() } finally { end() }
  })
  try {
    expect(mount('第一处')).toBe('第一处')
    expect(mount('第二处')).toBe('第二处')
  } finally { dispose() }
})

test('无需在创建时选择输入控制，晚取得的字段更新已经订阅的核心输入', () => {
  type Props = { value: Source<string>; count: Source<number>; label?: string }
  const value = createState('起始值')
  const count = createState(1)
  const { captured, observed, getPropStateProxy, dispose } = createRoot(dispose => {
    const { props, getPropStateProxy } = createKitProps<Props>({ value, count }, {})
    const captured = props.value
    const observed = createMemo(() => [val(captured), val(props.count)])
    return { captured, observed, getPropStateProxy, dispose }
  })

  try {
    expect(observed()).toEqual(['起始值', 1])

    const valueControl = getPropStateProxy('value')
    const countControl = getPropStateProxy('count')
    expect(valueControl).toBe(captured)
    valueControl.set('实例覆盖')
    countControl.set(2)
    flush()

    expect(observed()).toEqual(['实例覆盖', 2])
    expect(val(value)).toBe('实例覆盖')
    expect(val(count)).toBe(2)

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
    const { props } = createKitProps<Props>({
      get children() { return useContext(LocalContext) },
    }, {})

    const outlet = children(() => createComponent(LocalContext, {
      value: '内部',
      get children() { return val(props.children) },
    }))
    try {
      return outlet()
    } finally {
      dispose()
    }
  })

  expect(value).toBe('内部')
})

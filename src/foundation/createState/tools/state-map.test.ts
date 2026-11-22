/** 验证统一映射入口的默认顺序、显式依赖与按需缓存。 */
import { NotReadyError, createRoot, flush } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createState, type State } from '../state'
import { val } from '../read'
import { state } from './state'
import { slice } from '../read'

test('异步映射完成后才选默认值，同一轮等待不重放 mapper', async () => {
  const request = Promise.withResolvers<undefined>()
  const mapper = vi.fn(() => request.promise)
  const node = createRoot(() =>
    state(createState(1), { map: mapper, defaultValue: '缺省' }),
  )
  expectTypeOf(node).toEqualTypeOf<State<'缺省'>>()
  expect(mapper).not.toHaveBeenCalled()
  expect(() => val(node)).toThrow(NotReadyError)
  expect(mapper).toHaveBeenCalledTimes(1)
  request.resolve(undefined)
  await slice(node)
  expect(val(node)).toBe('缺省')
  expect(val(node)).toBe('缺省')
  expect(mapper).toHaveBeenCalledTimes(1)
})

test('默认 Promise 交给异步读取，默认函数返回的函数保留为数据', async () => {
  const request = Promise.withResolvers<number>()
  const node = state(undefined, { defaultValue: request.promise })
  expect(() => val(node)).toThrow(NotReadyError)
  request.resolve(7)
  await slice(node)
  expect(val(node)).toBe(7)
  expect(val(node)).toBe(7)

  const handler = vi.fn(() => '内容')
  const withHandler = state(undefined, { defaultValue: () => handler })
  expect(val(withHandler)).toBe(handler)
  expect(val(withHandler)).toBe(handler)
  expect(handler).not.toHaveBeenCalled()
})

test('mapper 内隐式读取不建立依赖，默认 State 与函数只在选中时消费', () => {
  const scope = createRoot(dispose => {
    const base = createState<number | undefined>(1)
    const offset = createState(10)
    const fallback = createState('缺省')
    const mapper = vi.fn((value: number | undefined) =>
      value == null ? undefined : value + val(offset),
    )
    const defaultValue = vi.fn(() => ({ label: val(fallback) }))
    return {
      base,
      offset,
      fallback,
      mapper,
      defaultValue,
      node: state(base, { map: mapper, defaultValue }),
      dispose,
    }
  })
  try {
    expect(val(scope.node)).toBe(11)
    expect(scope.defaultValue).not.toHaveBeenCalled()
    scope.offset.set(20)
    flush()
    expect(val(scope.node)).toBe(11)
    expect(scope.mapper).toHaveBeenCalledTimes(1)
    scope.base.set(undefined)
    flush()
    expect(val(scope.node)).toEqual({ label: '缺省' })
    const cached = val(scope.node)
    expect(val(scope.node)).toBe(cached)
    expect(scope.defaultValue).toHaveBeenCalledTimes(1)
    scope.fallback.set('更新缺省')
    flush()
    expect(val(scope.node)).toEqual({ label: '更新缺省' })
    expect(scope.mapper).toHaveBeenCalledTimes(2)
    const directDefault = state(undefined, { defaultValue: scope.fallback })
    expect(val(directDefault)).toBe('更新缺省')
    scope.fallback.set('再次更新')
    flush()
    expect(val(directDefault)).toBe('再次更新')
  } finally {
    scope.dispose()
  }
})

test('映射与默认配置节点首读前仍接受显式上游覆盖', () => {
  const scope = createRoot(dispose => {
    const base = createState(1)
    const mapper = vi.fn((value: number) => value * 2)
    const node = state(base, { map: mapper, defaultValue: 0 })
    return { base, mapper, node, dispose }
  })
  try {
    scope.node.set(9)
    flush()
    scope.base.set(3)
    flush()
    expect(scope.mapper).not.toHaveBeenCalled()
    expect(val(scope.node)).toBe(6)
    expect(scope.mapper).toHaveBeenCalledTimes(1)
  } finally {
    scope.dispose()
  }
})

for (const kind of ['默认函数', 'mapper 返回节点'] as const) {
  test(`${kind}的来源归创建作用域，首个消费者退出后继续更新`, () => {
    let computes = 0
    const scope = createRoot(dispose => {
      const source = state(1)
      const read = () => {
        computes++
        return val(source)
      }
      const node =
        kind === '默认函数'
          ? state(undefined, { defaultValue: read })
          : state(true, () => state(read))
      return { source, node, dispose }
    })
    try {
      createRoot(dispose => {
        expect(val(scope.node)).toBe(1)
        dispose()
      })
      scope.source.set(2)
      flush()
      expect(val(scope.node)).toBe(2)
      expect(computes).toBe(2)
      scope.dispose()
      scope.source.set(3)
      flush()
      expect(val(scope.node)).toBe(2)
      expect(computes).toBe(2)
    } finally {
      scope.dispose()
    }
  })
}

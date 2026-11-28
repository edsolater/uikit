/**
 * Props 合并视图的字段枚举契约。
 *
 * 验证键的范围、顺序及动态来源更新，区分字段枚举与字段值消费。
 *
 * 防止减少中间分配时丢失特殊字段或提前读取 getter。
 */
import { createRoot, createSignal, flush } from 'solid-js'
import { expect, test, vi } from 'vitest'
import { mergeProps } from './render'

test('多来源枚举保留 Symbol、不可枚举字段和首次出现顺序，不读取字段值', () => {
  /** 各层共享的 Symbol 字段同样只枚举一次。 */
  const symbol = Symbol('共享字段')

  /** 单纯枚举键不应唤起字段 getter。 */
  const readValue = vi.fn(() => 3)

  /** 不可枚举字段仍属于 Proxy 的完整自有键集合。 */
  const first = Object.defineProperties({ shared: 1 }, {
    lazy: { enumerable: true, get: readValue },
    hidden: { value: 2 },
    [symbol]: { value: '首层' },
  })

  /** 同名 undefined 继续回退，新增字段保持来源顺序。 */
  const merged = mergeProps(first, { shared: undefined, tail: 4, [symbol]: '末层' })
  expect(Reflect.ownKeys(merged)).toEqual(['shared', 'lazy', 'hidden', symbol, 'tail'])
  expect(readValue).not.toHaveBeenCalled()
  expect(merged.shared).toBe(1)
  expect(merged[symbol]).toBe('末层')
})

test('单来源快速路径与空来源仍保留完整枚举范围', () => {
  /** 单来源不需要去重，但不能缩减为 Object.keys 的范围。 */
  const symbol = Symbol('字段')

  /** 隐藏字符串键与 Symbol 都需保留。 */
  const source = Object.defineProperty({ [symbol]: 1 }, 'hidden', { value: 2 })
  expect(Reflect.ownKeys(mergeProps(source))).toEqual(['hidden', symbol])
  expect(Reflect.ownKeys(mergeProps())).toEqual([])
})

test('动态来源替换后重新取得键集合，不把初次枚举缓存为快照', () => {
  /** 替换来源后，枚举必须反映新记录。 */
  const [record, update] = createSignal<Record<string, number>>({ first: 1 })

  /** 末层字段与动态来源共同组成当前视图，后续更新从创建作用域外发起。 */
  const { merged, dispose } = createRoot(dispose => ({
    merged: mergeProps(record, { tail: 3 }),
    dispose,
  }))
  try {
    expect(Reflect.ownKeys(merged)).toEqual(['first', 'tail'])
    update({ next: 2 })
    flush()
    expect(Reflect.ownKeys(merged)).toEqual(['next', 'tail'])
    expect(merged.next).toBe(2)
  } finally {
    dispose()
  }
})

/** 验证只读第三方来源通过同一桥接持续提供 State 值。 */
import { createRoot, createSignal, flush } from 'solid-js'
import { expect, expectTypeOf, test, vi } from 'vitest'
import { createStateFromAccessor } from './createStateFromAccessor'
import { slice } from './slice'
import { val } from './val'

test('创建时不读取 accessor，消费时读取并跟随后续变化', async () => {
  const scope = createRoot(dispose => {
    const [read, write] = createSignal({ label: '初值' })
    const accessor = vi.fn(read)
    const node = createStateFromAccessor(accessor)
    return { node, accessor, read, write, dispose }
  })
  try {
    expect(scope.accessor).not.toHaveBeenCalled()
    expectTypeOf(val(scope.node)).toEqualTypeOf<{ label: string }>()
    const first = val(scope.node)
    expect(first).toEqual({ label: '初值' })
    expect(val(scope.node)).toBe(first)
    expect(scope.accessor).toHaveBeenCalledTimes(1)
    scope.node.set({ label: '本地写入' })
    expect(val(scope.node)).toEqual({ label: '本地写入' })
    expect(scope.read()).toBe(first)
    expect(scope.accessor).toHaveBeenCalledTimes(1)
    scope.write({ label: '新值' })
    flush()
    expect(await slice(scope.node)).toEqual({ label: '新值' })
    expect(scope.accessor).toHaveBeenCalledTimes(2)
  } finally {
    scope.dispose()
  }
})

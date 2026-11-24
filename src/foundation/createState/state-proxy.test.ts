/** 验证缓存属性节点跟随父实例存活，首次读取它的子作用域退出不使节点失效。 */
import { createRoot, flush } from 'solid-js'
import { expect, test } from 'vitest'
import { createEffect } from '../createEffect'
import { val } from './read'
import { createState } from './tools/createState'

test('子作用域首次创建属性节点，退出后重新消费同一属性仍跟随父值', () => {
  const scope = createRoot(dispose => {
    const parent = createState({ label: '初值' })
    const first = createRoot(disposeChild => ({ node: parent.label, disposeChild }))
    expect(val(first.node)).toBe('初值')
    first.disposeChild()
    const observed: string[] = []
    const disposeNext = createRoot(disposeChild => {
      createEffect(parent.label, value => { observed.push(value) })
      return disposeChild
    })
    return { parent, first: first.node, observed, disposeNext, dispose }
  })
  try {
    flush()
    expect(scope.parent.label).toBe(scope.first)
    expect(scope.observed).toEqual(['初值'])
    scope.parent.set({ label: '后值' })
    flush()
    expect(scope.observed).toEqual(['初值', '后值'])
    expect(val(scope.first)).toBe('后值')
  } finally { scope.disposeNext(); scope.dispose() }
})

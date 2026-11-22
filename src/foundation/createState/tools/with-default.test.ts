/** 默认值快捷入口沿用 State 的来源跟随、值域与独立写入。 */
import { createRoot, flush } from 'solid-js'
import { expect, expectTypeOf, test } from 'vitest'
import { createState } from './createState'
import type { State } from '../state'
import { val } from '../read'
import { withDefault } from './with-default'

test('只补全空值，跟随 State 更新且写入不回写来源', () => {
  const scope = createRoot(dispose => {
    const fieldValue = createState<string | number | boolean | null | undefined>(undefined)
    return { fieldValue, result: withDefault(fieldValue, '缺省'), dispose }
  })
  try {
    expectTypeOf(withDefault(undefined, '缺省')).toEqualTypeOf<State<'缺省'>>()
    expectTypeOf(scope.result).toEqualTypeOf<State<string | number | boolean>>()
    expect(val(scope.result)).toBe('缺省')
    for (const value of [false, 0, '', '内容', null, undefined]) {
      scope.fieldValue.set(value)
      flush()
      expect(val(scope.result)).toBe(value ?? '缺省')
    }
    scope.result.set('本地')
    flush()
    expect(val(scope.result)).toBe('本地')
    expect(val(scope.fieldValue)).toBeUndefined()
    scope.fieldValue.set('更新')
    flush()
    expect(val(scope.result)).toBe('更新')
  } finally {
    scope.dispose()
  }
})

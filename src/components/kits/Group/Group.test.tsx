/**
 * Group 的公开输入边界验证。
 *
 * 编译期拒绝节点行为与任意样式，保留区域用途和存在条件。
 *
 * 类型示例不执行，避免为接口验收创建 DOM。
 */
import { expectTypeOf, test } from 'vitest'
import { Group, type GroupProps } from './Group'

/**
 * 保留合法区域声明，并由 TypeScript 检查非法输入不能进入接口。
 */
function verifyRegionCalls() {
  Group({ label: '始终存在的区域' })
  Group({ label: '条件区域', if: false, children: '内容' })
  // @ts-expect-error 区域必须先说明用途。
  Group({ if: true })
  // @ts-expect-error Group 不承载点击行为。
  Group({ label: '区域', onClick: () => {} })
  // @ts-expect-error Group 不提供原生事件袋。
  Group({ label: '区域', on: { click: () => {} } })
  // @ts-expect-error Group 不提供原生字段袋。
  Group({ label: '区域', htmlProps: { role: 'button' } })
  // @ts-expect-error Group 不改变根节点类型。
  Group({ label: '区域', as: 'button' })
  // @ts-expect-error Group 不提供节点控制器。
  Group({ label: '区域', ref: () => {} })
  // @ts-expect-error Group 不承担任意节点样式。
  Group({ label: '区域', style: { padding: '1rem' } })
}

test('区域输入只有用途、存在条件和子内容', () => {
  expectTypeOf<keyof GroupProps>().toEqualTypeOf<'label' | 'if' | 'children'>()
})

/**
 * Block 的公开输入边界验证。
 *
 * 检查语义标签及原生字段沿用 Piv，实例控制留给所属 Kit。
 *
 * 类型示例不执行，避免为接口验收创建 DOM。
 */
import { expectTypeOf, test } from 'vitest'
import type { PivProps } from '../../Piv/Piv'
import { Block, type BlockProps } from './Block'

/**
 * 核对具名区域、原生正文和组件 ref 各自的输入位置。
 */
function verifyRegionCalls() {
  Block({ label: '始终存在的区域' })
  Block({ label: '条件区域', if: false, children: '内容' })
  Block({ as: 'article', htmlProps: { title: '正文' }, children: '内容' })
  // @ts-expect-error Block 的节点引用使用 domRef，组件 ref 由外层 Kit 定义。
  Block({ as: 'section', ref: () => {} })
}

test('Block 沿用对应原生标签的 Piv 输入', () => {
  expectTypeOf<BlockProps>().toEqualTypeOf<PivProps>()
  expectTypeOf<BlockProps<'article'>>().toEqualTypeOf<PivProps<'article'>>()
})

/** Drag and Drop Example：同一次组合共享内部身份，不同组拒绝。 */
import { createState, source, val } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { Piv } from '@/components/Piv/Piv'
import { Card } from '@/components/kits/Card/Card'
import { Content } from '@/components/kits/Content/Content'
import './grouped-drag-and-drop.style'
import { configPlugin } from '../../../tools/configPlugin'
import { dragAndDrop } from '@/components/plugins/kits/dragAndDrop/dragAndDrop'

type ExampleGroup = ReturnType<typeof dragAndDrop>

/**
 * 展示两组相互独立的拖放；只有同组接收后更新结果。
 * @returns 两组互不干扰的拖放区域
 * @example
 * <GroupedDragAndDropExample /> // 跨组拖放不更新结果
 */
export function GroupedDragAndDropExample() {
  const results = createState<Partial<Record<'A' | 'B', string>>>({})

  const groupA_ = configPlugin(dragAndDrop, {
    draggable: { payload: 'A payload' },
    droppable: {
      onDrop: ({ payload }) =>
        results.A.set(`A 接收到 ${String(payload)}`),
    },
  })
  const groupB_ = configPlugin(dragAndDrop, {
    draggable: { payload: 'B payload' },
    droppable: {
      onDrop: ({ payload }) =>
        results.B.set(`B 接收到 ${String(payload)}`),
    },
  })

  /**
   * 呈现一组拖动源、接收区及其结果。
   * @param name - 组名
   * @param group_ - 限定拖放范围的分组信息
   * @returns 本组的拖放界面
   * @example
   * renderGroup(name, group_) // 只响应组内拖放
   */
  const renderGroup = (name: 'A' | 'B', group_: ExampleGroup) => (
    <Piv class="drag-drop-example-group">
      <strong>组 {name}</strong>
      <Piv use={group_.plugins.draggable} class="drag-drop-example-card">
        拖动 {name}
      </Piv>
      <Piv
        use={group_.plugins.droppable}
        class="drag-drop-example-target"
        style={declareTokenStyles({ 'drop-received': source(results[name], value => value ? 1 : 0) })}
        htmlProps={{ 'data-drop-received': val(results[name]) ? 'true' : false }}
      >
        <span class="drag-drop-example-target-label">放入 组 {name}</span>
        <output class="drag-drop-example-target-result" aria-live="polite">
          {val(results[name]) ?? '等待同组材料'}
        </output>
      </Piv>
    </Piv>
  )

  return (
    <Card class="example-card">
      <Content>
        <div class="example-card-head">
          <span>Plugin</span>
          <h2>Drag and Drop 分组</h2>
        </div>
        <p>
          同组显示绿色并允许放下；从 A 拖到 B 时显示拒绝状态且不触发 onDrop。
        </p>

        <div class="drag-drop-example-grid">
          {renderGroup('A', groupA_)}
          {renderGroup('B', groupB_)}
        </div>
      </Content>
    </Card>
  )
}

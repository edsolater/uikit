import { createState, For, mapArray, state, val } from '@/foundation'
import { Tabs } from '@/components/kits/Tabs/Tabs'
import { Piv } from '@/components/Piv/Piv'
import type { FlowGroup } from '../bindings'
import { Container } from '@/components/kits/Container/Container'
import { Content } from '@/components/kits/Content/Content'
import { TextArea } from '@/components/kits/TextArea/TextArea'
import { usePlugin } from '../../../tools/usePlugin'
import { flow } from '../flow'
import { flowArea } from '../flowArea'
import './basic.style'

/**
 * 示例决定名称、选择和控件。当前内容离组时，改看该组最后一项。
 * @param group - 区域交付的操作与成员
 * @param labels - 业务标识对应的显示名称
 * @returns 界面挂入分区，原位置返回空值
 * @example
 * reportTabs(group, { notes: '记录' }) // 为笔记提供可拖动的记录标签
 */
export function reportTabs(group: FlowGroup, labels: Record<string, string>) {
  const selected = createState<string>()
  const items = mapArray(
    () => val(group.members),
    // 同一成员沿用同一标签和插槽，重排时保留已挂载内容。
    item => ({
      value: item.id,
      label: labels[item.id],
      use: item.handle,
      letSlot: item.slot,
    }),
  )
  const current = state(() => items().find(item => item.value === val(selected)) ?? items().at(-1))
  return group.mount(
    <Tabs
      class="report-tabs"
      label="研究结果"
      keepMounted
      items={items()}
      value={val(current)?.value ?? ''}
      onChange={selected.set}
    >
      {id => {
        const item = items().find(candidate => candidate.value === id)!
        return <Piv class="report-slot" use={item.letSlot} />
      }}
    </Tabs>,
  )
}

/**
 * 拖动标签比较统计说明和记录，在记录里填写自己的观察。
 * @returns 包含两个标签和记录编辑框的排版区域
 * @example
 * const view = <FlowBasicExample /> // 挂载后可拖动标签并排核对数据
 */
export function FlowBasicExample() {
  const notes = createState('')
  const {
    plugin: letFlowArea,
    controller: { groups },
  } = usePlugin(flowArea)
  const { plugin: letSummaryFlow } = usePlugin(flow, { id: 'summary' })
  const { plugin: letNotesFlow } = usePlugin(flow, { id: 'notes' })
  return (
    <Container use={letFlowArea} style={{ height: '22rem' }}>
      <For each={groups}>{group => reportTabs(group, { summary: '统计说明', notes: '记录' })}</For>
      <Content use={letSummaryFlow}>
        <p>本周收集了 120 份问卷，其中 96 份填写完整。</p>
        <p>完整率按完整问卷数除以收到的问卷总数计算。</p>
      </Content>
      <Content use={letNotesFlow}>
        <p>周一收到 50 份，完整 42 份。</p>
        <p>周二收到 70 份，完整 54 份。</p>
        <TextArea label="观察记录" placeholder="写下核对结果" value={notes} onInput={notes.set} />
      </Content>
    </Container>
  )
}

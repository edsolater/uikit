import { createState } from '@/foundation'
import { Container } from '@/components/kits/Container/Container'
import { Content } from '@/components/kits/Content/Content'
import { TextArea } from '@/components/kits/TextArea/TextArea'
import { flow } from '../flow'
import { flowArea } from '../flowArea'

/**
 * 拖动标签比较统计说明和记录，在记录里填写自己的观察。
 * @returns 包含两个标签和记录编辑框的排版区域
 * @example
 * const view = <FlowBasicExample /> // 挂载后可拖动标签并排核对数据
 */
export function FlowBasicExample() {
  const notes = createState('')
  return (
    <Container use={flowArea()} style={{ height: '22rem' }}>
      <Content use={flow({ title: '统计说明' })}>
        <p>本周收集了 120 份问卷，其中 96 份填写完整。</p>
        <p>完整率按完整问卷数除以收到的问卷总数计算。</p>
      </Content>
      <Content use={flow({ title: '记录' })}>
        <p>周一收到 50 份，完整 42 份。</p>
        <p>周二收到 70 份，完整 54 份。</p>
        <TextArea label="观察记录" placeholder="写下核对结果" value={notes} onInput={notes.set} />
      </Content>
    </Container>
  )
}

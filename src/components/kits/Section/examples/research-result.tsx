/** 在同一结果页中呈现主题内容与独立的统计说明。 */
import { Flow } from '../../Flow/Flow'
import { Heading } from '../../Heading/Heading'
import { Panel } from '../../Panel/Panel'
import { Text } from '../../Text/Text'
import { Section } from '../Section'

export function ResearchResultExample() {
  return (
    <Flow $col>
      <Section label="复核结果">
        <Heading level={2}>复核结果</Heading>
        <Text>本周有 18 条记录通过复核，另外 3 条等待补充来源。</Text>
      </Section>
      <Panel label="统计口径">
        <Heading level={3}>统计口径</Heading>
        <Text>按记录提交日期归入对应周次。跨周补齐来源的记录仍计入原提交周。</Text>
      </Panel>
    </Flow>
  )
}

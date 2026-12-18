/** 在同一结果页中呈现主题内容与独立的统计说明。 */
import { Flex } from '../../Flex/Flex'
import { Heading } from '../../Heading/Heading'
import { Panel } from '../../Panel/Panel'
import { Text } from '../../Text/Text'
import { Section } from '../Section'

/**
 * 展示研究结果的分节排版。
 * @returns 研究结果页面
 * @example
 * <ResearchResultExample /> // 阅读分节内容
 */
export function ResearchResultExample() {
  return (
    <Flex $col>
      <Section label="复核结果">
        <Heading>复核结果</Heading>
        <Text>本周有 18 条记录通过复核，另外 3 条等待补充来源。</Text>
      </Section>
      <Panel label="统计口径">
        <Heading>统计口径</Heading>
        <Text>按记录提交日期归入对应周次。跨周补齐来源的记录仍计入原提交周。</Text>
      </Panel>
    </Flex>
  )
}

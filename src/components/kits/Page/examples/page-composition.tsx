/**
 * Page 的页面组合示例。
 *
 * 组合标题、副标题、刷新动作和目标正文。
 *
 * 让使用者观察页面阅读范围及独立组件的组织关系。
 */
import { Button, Card, Flex, Heading, Page, Text, Checkbox } from '../../..'
import { Section } from '../../Section/Section'
import { createState, val } from '@/foundation'
/**
 * 组合页面标题、正文和刷新动作，显示已刷新次数。
 * @returns 带刷新次数的页面
 * @example
 * <PageCompositionExample /> // 刷新后显示次数
 */
export function PageCompositionExample() {
  const count = createState(0)
  const showTitle = createState(true)
  return (
    <Page
      title={val(showTitle) ? '项目概览' : undefined}
      subtitle="查看当前工作的目标与进展。"
      actions={
        <Button
          onClick={() => {
            count.set(value => value + 1)
          }}
        >
          刷新示例
        </Button>
      }
    >
      <Flex $col>
        <Checkbox
          label="显示内建页标题"
          checked={showTitle}
          onChange={showTitle.set}
        />
        <Text>{`已刷新 ${count} 次`}</Text>
        <Card>
          <Section>
            <Heading>当前目标</Heading>
            <Text>让页面结构清晰，组件职责独立。</Text>
          </Section>
        </Card>
      </Flex>
    </Page>
  )
}

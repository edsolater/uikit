/** 展示普通内容中标题、结果与说明的阅读顺序。 */
import { Heading } from '../../Heading/Heading'
import { Text } from '../../Text/Text'
import { Content } from '../Content'

/**
 * 展示正文区域的内容边界。
 * @returns 包含标题的正文区域
 * @example
 * <ContentBoundaryExample /> // 显示带标题和后续步骤的正文
 */
export function ContentBoundaryExample() {
  return (
    <Content>
      <Heading>本周研究结果</Heading>
      <Text>已整理通过复核的样本。</Text>
      <Text strong>下一步</Text>
      <Text>可以打开清单，检查是否还有待确认的样本。</Text>
    </Content>
  )
}

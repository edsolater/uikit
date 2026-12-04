/** 展示普通内容中标题、结果与说明的阅读顺序。 */
import { Heading } from '../../Heading/Heading'
import { Text } from '../../Text/Text'
import { Title } from '../../Title/Title'
import { Content } from '../Content'

export function ContentBoundaryExample() {
  return (
    <Content>
      <Heading level={2}>本周研究结果</Heading>
      <Text>已整理通过复核的样本。</Text>
      <Title>下一步</Title>
      <Text>可以打开清单，检查是否还有待确认的样本。</Text>
    </Content>
  )
}

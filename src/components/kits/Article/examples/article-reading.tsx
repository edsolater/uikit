/** 展示以独立文章形式阅读的复核记录。 */
import { Card } from '../../Card/Card'
import { Heading } from '../../Heading/Heading'
import { Text } from '../../Text/Text'
import { Title } from '../../Title/Title'
import { Article } from '../Article'

export function ArticleReadingExample() {
  return (
    <Card>
      <Article label="复核记录">
        <Heading level={2}>复核记录</Heading>
        <Text>本周逐项核对了样本与对应的原始记录。</Text>
        <Title>复核结果</Title>
        <Text>原始记录齐备的样本已归档，其他样本已退回补充。</Text>
      </Article>
    </Card>
  )
}

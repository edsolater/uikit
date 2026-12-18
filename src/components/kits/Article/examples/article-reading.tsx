/** 展示以独立文章形式阅读的复核记录。 */
import { Card } from '../../Card/Card'
import { Heading } from '../../Heading/Heading'
import { Text } from '../../Text/Text'
import { Article } from '../Article'

/**
 * 展示文章的标题和正文排版。
 * @returns 文章阅读示例
 * @example
 * <ArticleReadingExample /> // 显示文章卡片
 */
export function ArticleReadingExample() {
  return (
    <Card>
      <Article label="复核记录">
        <Heading>复核记录</Heading>
        <Text>本周逐项核对了样本与对应的原始记录。</Text>
        <Text strong>复核结果</Text>
        <Text>原始记录齐备的样本已归档，其他样本已退回补充。</Text>
      </Article>
    </Card>
  )
}

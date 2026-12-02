/**
 * 文档标题层级示例。
 *
 * 展示一篇指南中逐层嵌套的内容块。
 *
 * 让使用者按内容结构选择标题，而非把字号当作层级。
 */
import { Block, Flow, Heading, Text, Title } from '../../..'

/**
 * 呈现指南、章节和小节的标题关系。
 */
export function HeadingLevelsExample() {
  return (
    <Block as="section" label="使用指南">
      <Heading level={1} description="了解如何按内容组织标题。">
        使用指南
      </Heading>
      <Flow $col>
        <Title description="这段说明补充的是正文标题。">先找内容块的主题</Title>
        <Text p>H1 是整篇页面或文档的主题总入口。</Text>
        <Block as="section" label="标题结构">
          <Heading level={2}>标题结构</Heading>
          <Flow $col>
            <Text p>H2 划分主要职责或领域。</Text>
            <Block as="section" label="层级选择">
              <Heading level={3}>层级选择</Heading>
              <Flow $col>
                <Text p>H3 定位一个可以独立讨论的具体议题。</Text>
                <Block as="section" label="最小子主题">
                  <Heading level={4}>最小子主题</Heading>
                  <Text p>H4 是最小可定位引用的子主题。更细内容使用正文、列表或表格。</Text>
                </Block>
              </Flow>
            </Block>
          </Flow>
        </Block>
      </Flow>
    </Block>
  )
}

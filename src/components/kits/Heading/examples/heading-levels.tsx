/**
 * 文档标题层级示例。
 *
 * 展示一篇指南中逐层嵌套的内容块。
 *
 * 让使用者按内容结构选择标题，而非把字号当作层级。
 */
import { Title, Section, Text } from '../../..'

/**
 * Section 的嵌套决定大纲，每个 Title 直接读取所属章节的层级。
 * @returns 分层标题和正文
 * @example
 * <HeadingLevelsExample /> // 对照不同层级的标题
 */
export function HeadingLevelsExample() {
  return (
    <Section label="使用指南">
      <Title description="了解如何按内容组织标题。">
        使用指南
      </Title>
      <Text strong>先找内容块的主题</Text>
      <Text>H1 是整篇页面或文档的主题总入口。</Text>
      <Section label="标题结构">
        <Title>标题结构</Title>
        <Text>H2 划分主要职责或领域。</Text>
        <Section label="层级选择">
          <Title>层级选择</Title>
          <Text>H3 定位一个可以独立讨论的具体议题。</Text>
          <Section label="最小子主题">
            <Title>最小子主题</Title>
            <Text>H4 表示本节下的子主题。</Text>
          </Section>
        </Section>
      </Section>
    </Section>
  )
}

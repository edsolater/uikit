/**
 * Article 是独立正文的语义组件。
 *
 * 固定原生 article 身份并保留正文内容和节点声明。
 *
 * 让正文语义独立于 Card 等承载组件的外观。
 */
import { Content } from '../Content/Content'
import { kit } from '../../tools/kit'
import {
  componentName,
  type ArticleProps,
} from './Article.prop'
import './Article.style'

/**
 * 用原生 article 根表达独立正文，正文的阅读排版由 Content 提供。
 *
 * 常规承载写成 <Card><Article>正文</Article></Card>；正文中的内容卡片也可放在 Article 内。
 */
export const Article = kit<ArticleProps>(
  {
    name: componentName,
    componentDescription: '承载独立正文',
  },
  // 用文章语义组织正文
  (props, { name }) => (
    <Content as="article" shadowProps={props} class={name}>
      {props.children}
    </Content>
  ),
)

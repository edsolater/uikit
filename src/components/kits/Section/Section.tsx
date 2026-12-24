import { Content } from '../Content/Content'
import { kit } from '../../tools/kit'
import {
  componentName,
  type SectionProps,
} from './Section.prop'
import './Section.style'

/**
 * 组织页面或文章主线中的一个主题。主题标题由调用方通过 Heading 提供。
 * 用原生 section 承接语义，内容的阅读间距与裁边交给 Content。
 */
export const Section = kit<SectionProps>(
  {
    name: componentName,
    componentDescription: '组织主体中的一个主题',
  },
  // 标记独立的内容章节
  (props, { name }) => (
    <Content as="section" shadowProps={props} class={name}>
      {props.children}
    </Content>
  ),
)

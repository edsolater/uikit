import { Content } from '../Content/Content'
import { kit, type KitComponent } from '../../tools/kit'
import {
  componentName,
  sectionPropDefinition,
  type SectionController,
  type SectionProps,
} from './Section.prop'

/**
 * 组织页面或文章主线中的一个主题。主题标题由调用方通过 Heading 提供。
 * 用原生 section 承接语义，内容的阅读间距与裁边交给 Content。
 */
export const Section: KitComponent<{
  props: SectionProps
  controller: SectionController
}> = kit(
  {
    name: componentName,
    componentDescription: '组织主体中的一个主题',
    propDefinition: sectionPropDefinition,
  },
  (props, { name }) => (
    <Content as="section" shadowProps={props} class={name}>
      {props.children}
    </Content>
  ),
)

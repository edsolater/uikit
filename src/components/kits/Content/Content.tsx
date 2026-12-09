/**
 * Content 在一个普通文档流中组织标题、文字、图片和其他内容。
 *
 * 容器负责收齐内容的四周边缘，并按内容顺序保留留白。
 * 横排、纵排和网格由 Flex、Grid 负责；完整的独立文章使用 Article。
 */
import { Piv } from '../../Piv/Piv'
import { kit, useNestingLevel } from '../../tools/kit'
import {
  componentName,
  contentPropDefinition,
  type ContentProps,
  type ContentController,
  type ContentTag,
} from './Content.prop'
import './Content.style'

/** 整理同一区域内的内容，为 Article 等语义组件提供相同的排版。 */
export const Content = kit<ContentProps, ContentController, typeof contentPropDefinition>(
  {
    name: componentName,
    componentDescription: '组织内容排版',
    propDefinition: contentPropDefinition,
  },
  (props, { name }) => {
    const as = props.as
    useNestingLevel(Content, as === 'main' ? 1 : 'auto')
    return (
      <Piv<ContentTag> as={as} shadowProps={props} class={name}>
        {props.children}
      </Piv>
    )
  },
)

/**
 * Flex 沿单一主轴依次排列界面项，可以横排或纵排。
 *
 * 组织子内容并接入共同的说明、引用和样式输入。
 *
 * 二维行列分配交给 Grid；段落、标题等内容保留在 Content 的普通文档流。
 */
import { kit } from '../../tools/kit'
import { Container } from '../Container/Container'
import { flexStyleConfig } from './Flex.style'
import {
  componentName,
  flexPropDefinition,
  type FlexProps,
  type FlexController,
} from './Flex.prop'

/**
 * 按一维主轴排列界面项。默认横排、可换行并在交叉轴居中。
 * 必要的纵向排列通过配置表达，子结构和节点声明交给同一布局根。
 */
export const Flex = kit<FlexProps, FlexController, typeof flexPropDefinition>(
  {
    name: componentName,
    componentDescription: '组织内容方向',
    propDefinition: flexPropDefinition,
    $styleConfig: flexStyleConfig,
  },
  (props, { name }) => (
    <Container shadowProps={props} class={name}>
      {props.children}
    </Container>
  ),
)

import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import {
  componentName,
  type ContainerProps,
} from './Container.prop'
import './Container.style'

/** 组织可用空间，供后代按容器尺寸排版。内容的标题层级仍由 Content 建立。 */
export const Container = kit<ContainerProps>(
  {
    name: componentName,
    componentDescription: '组织子项的排版空间',
  },
  // 用容器承接布局声明
  (props, { name }) => (
    <Piv shadowProps={props} class={name}>
      {props.children}
    </Piv>
  ),
)

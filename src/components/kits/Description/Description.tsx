/**
 * 呈现所属标题的补充说明。
 *
 * 保留可组合内容与公共节点输入。
 *
 * 标题层级和配对由所属组件决定。
 */
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent } from '../../tools/kit'
import {
  componentName,
  descriptionPropDefinition,
  type DescriptionProps,
  type DescriptionController,
} from './Description.prop'
import './Description.style'

/**
 * 显示可组合的说明内容。
 */
export const Description: KitComponent<{ props: DescriptionProps; controller: DescriptionController }> = kit(
  { name: componentName, componentDescription: '显示补充说明', propDefinition: descriptionPropDefinition },
  (props, { name }) => (
    <Piv shadowProps={props} class={name}>
      {props.children}
    </Piv>
  ),
)

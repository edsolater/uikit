/** 把共同描述同一主体的信息归在一起，并留出组间距离。 */
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import { componentName, type GroupProps, type GroupTag } from './Group.prop'
import './Group.style'

export const Group = kit<GroupProps>(
  {
    name: componentName,
    componentDescription: '归组同一主体的信息',
  },
  // 将相关内容放进同一组
  (props, { name }) => (
    <Piv<GroupTag> shadowProps={props} class={name}>
      {props.children}
    </Piv>
  ),
)

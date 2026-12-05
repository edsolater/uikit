/** 把共同描述同一主体的信息归在一起，并留出组间距离。 */
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent } from '../../tools/kit'
import { componentName, groupPropDefinition, type GroupController, type GroupProps, type GroupTag } from './Group.prop'
import './Group.style'

export const Group: KitComponent<{ props: GroupProps; controller: GroupController }> = kit(
  {
    name: componentName,
    componentDescription: '归组同一主体的信息',
    propDefinition: groupPropDefinition,
  },
  (props, { name }) => (
    <Piv<GroupTag> shadowProps={props} class={name}>
      {props.children}
    </Piv>
  ),
)

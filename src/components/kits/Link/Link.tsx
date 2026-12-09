/**
 * 保留原生目标语义的导航链接。
 *
 * 表达链接目标和另开页面。
 *
 * 让导航机制与调用方的链接内容各自独立。
 */
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import {
  componentName,
  linkPropDefinition,
  type LinkProps,
  type LinkController,
} from './Link.prop'
import { link } from '../../plugins/kits/link/link'

/**
 * 保留原生导航和另开页面语义的链接。
 */
export const Link = kit<LinkProps, LinkController, typeof linkPropDefinition>(
  {
    name: componentName,
    componentDescription: '导航到目标页面',
    propDefinition: linkPropDefinition,
  },
  props => (
    <Piv<'a'>
      shadowProps={props}
      use={link({ href: props.href, get openInNewTab() { return props.openInNewTab } })}
    >
      {props.children}
    </Piv>
  ),
)

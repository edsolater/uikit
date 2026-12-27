/**
 * 保留原生目标语义的导航链接。
 *
 * 表达链接目标和另开页面。
 *
 * 让导航机制与调用方的链接内容各自独立。
 */
import { configPlugin } from '../../plugins/tools/configPlugin'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import {
  componentName,
  type LinkProps,
} from './Link.prop'
import { linkAnchor } from '../../plugins/kits/link/link'

/**
 * 保留原生导航和另开页面语义的链接。
 */
export const Link = kit<LinkProps>(
  {
    name: componentName,
    componentDescription: '导航到目标页面',
  },
  // 把链接行为交给锚点插件
  (props, { addController }) => {
    const { plugin: anchor_, controller } = configPlugin(linkAnchor, { href: props.href, openInNewTab: props.openInNewTab })
    addController({ click: controller.click })
    return (
      <Piv<'a'>
        shadowProps={props}
        htmlProps={props.htmlProps}
        use={anchor_}
      >
        {props.children}
      </Piv>
    )
  },
)

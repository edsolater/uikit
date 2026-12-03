/** UIKit 的应用根：接入基础样式、默认主题与独立根上下文。 */
import '@/css/uikit-root.css'
import { cssRoot } from '@/style-system'
import { kit, type KitComponent } from '../../tools/kit'
import { Block } from '../Block/Block'
import { KitContextRoot, type KitContextNode } from '../kitContext'
import {
  componentName,
  uikitRootPropDefinition,
  type UIKitRootProps,
  type UIKitRootController,
} from './UIKitRoot.prop'
import './UIKitRoot.style'

/** 在读取子内容前提交静态样式，文档级宿主不随组件卸载移除。 */
export const UIKitRoot: KitComponent<{
  props: UIKitRootProps
  controller: UIKitRootController
}> = kit(
  {
    name: componentName,
    componentDescription: '接入 UIKit 应用根',
    propDefinition: uikitRootPropDefinition,
  },
  (props, { name }) => {
    const rootNode: KitContextNode = { isRoot: true }
    cssRoot.mount({ createHost: true })
    return (
      <KitContextRoot value={rootNode}>
        <Block shadowProps={props} class={name}>
          {props.children}
        </Block>
      </KitContextRoot>
    )
  },
)

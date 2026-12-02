/** 显式采用 UIKit 的基础排版与主题外观。 */
import { kit, type KitComponent } from '../../tools/kit'
import { Block } from '../Block/Block'
import {
  componentName,
  basicUikitThemePropDefinition,
  type BasicUikitThemeProps,
  type BasicUikitThemeController,
} from './BasicUikitTheme.prop'
import './BasicUikitTheme.style'

/** 只影响实际承载的内容，不修改文档根节点或安装全局皮肤。 */
export const BasicUikitTheme: KitComponent<{
  props: BasicUikitThemeProps
  controller: BasicUikitThemeController
}> = kit(
  {
    name: componentName,
    componentDescription: '采用基础主题',
    propDefinition: basicUikitThemePropDefinition,
  },
  (props, { name }) => (
    <Block shadowProps={props} class={name}>
      {props.children}
    </Block>
  ),
)

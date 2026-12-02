/**
 * Divider 是信息流中的内容分隔组件。
 *
 * 用原生 hr 和独立组件身份表达当前位置的内容分割。
 *
 * 调用方按内容意义选择分隔位置。
 */
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent } from '../../tools/kit'
import {
  componentName,
  dividerPropDefinition,
  type DividerController,
  type DividerProps,
} from './Divider.prop'
import './Divider.style'

/**
 * 在调用位置表达信息内容的分割。
 */
export const Divider: KitComponent<{ props: DividerProps; controller: DividerController }> = kit(
  {
    name: componentName,
    componentDescription: '分割信息内容',
    propDefinition: dividerPropDefinition,
  },
  (props, { name }) => <Piv as="hr" shadowProps={props} class={name} />,
)

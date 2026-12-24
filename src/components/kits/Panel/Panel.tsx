import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import {
  componentName,
  type PanelProps,
} from './Panel.prop'
import './Panel.style'

/**
 * 组织围绕当前主体的辅助信息，例如背景资料或指标说明。
 * 用原生 aside 承接语义，保留子项的自然间距。
 */
export const Panel = kit<PanelProps>(
  {
    name: componentName,
    componentDescription: '组织主体的辅助信息',
  },
  (props, { name }) => (
    <Piv as="aside" shadowProps={props} class={name}>
      {props.children}
    </Piv>
  ),
)

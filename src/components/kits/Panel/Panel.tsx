import { Content } from '../Content/Content'
import { kit } from '../../tools/kit'
import {
  componentName,
  type PanelProps,
} from './Panel.prop'

/**
 * 组织围绕当前主体的辅助信息，例如背景资料或指标说明。
 * 用原生 aside 承接语义，内部沿用 Content 排版，位置由共同布局容器决定。
 */
export const Panel = kit<PanelProps>(
  {
    name: componentName,
    componentDescription: '组织主体的辅助信息',
  },
  // 用侧栏语义展示面板
  (props, { name }) => (
    <Content as="aside" shadowProps={props} class={name}>
      {props.children}
    </Content>
  ),
)

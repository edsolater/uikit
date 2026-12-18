/**
 * 呈现所属标题的补充说明。
 *
 * 保留可组合内容与公共节点输入。
 *
 * 标题层级和配对由所属组件决定。
 */
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import {
  componentName,
  type DescriptionProps,
} from './Description.prop'
import './Description.style'

/**
 * 显示可组合的说明内容。
 */
export const Description = kit<DescriptionProps>(
  { name: componentName, componentDescription: '显示补充说明' },
  // 渲染补充说明
  (props, { name }) => (
    <Piv shadowProps={props} class={name}>
      {props.children}
    </Piv>
  ),
)

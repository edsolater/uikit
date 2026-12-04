/**
 * Grid 是按行与列分配界面空间的二维布局组件。
 *
 * 将内容与区域名称交给同一真实根，样式配置由同名样式文件解释。
 *
 * 单轴顺序排列交给 Flow；段落、标题等内容保留在 Content 的普通文档流。
 */
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent } from '../../tools/kit'

import {
  componentName,
  gridPropDefinition,
  type GridProps,
  type GridController,
} from './Grid.prop'
import { gridStyleConfig } from './Grid.style'

/**
 * 按二维轨道排列界面项，默认单列并自动适应窄屏。
 */
export const Grid: KitComponent<{
  props: GridProps
  controller: GridController
}> = kit(
  {
    name: componentName,
    componentDescription: '按行列排列界面项',
    propDefinition: gridPropDefinition,
    $styleConfig: gridStyleConfig,
  },
  (props, { name }) => (
    <Piv shadowProps={props} class={name}>
      {props.children}
    </Piv>
  ),
)

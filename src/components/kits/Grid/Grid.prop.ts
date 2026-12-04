/**
 * Grid 的内容输入与实例控制协议。
 *
 * 声明网格内容和可访问名称，二维轨道通过独立样式配置表达。
 *
 * 子内容的外观和业务状态仍归各自组件。
 */
import {
  kitPropDefinition,
  type KitProps,
  type KitPropDefinition,
  type KitController,
} from '../../tools/kit'
import type { GridStyleConfig } from './Grid.style'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Grid'

/** 二维网格的公开输入；列模板、列跨度和间隙由 Grid 自己解释。 */
export type GridProps = KitProps<{
  $styleConfig: GridStyleConfig
  controller: GridController
}> & {
  // 自有输入。
}

/** 区域名称保持来源，由真实根元素消费。 */
export type GridPropDefinition = KitPropDefinition<{}>

/** 公开字段与公共节点协议的完整定义。 */
export const gridPropDefinition: GridPropDefinition = {
  ...kitPropDefinition,
}

/** 网格实例的输入控制，样式差异通过 props.$styleConfig 干预。 */
export interface GridController extends KitController<{
  props: GridProps
  propDefinition: GridPropDefinition
}> {}

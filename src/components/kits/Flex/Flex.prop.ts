/**
 * Flex 的公共输入与实例控制声明。
 *
 * 在同一处组合公共字段协议与组件自有定义。
 *
 * 渲染实现与样式解释分别由同名组件文件和样式文件承担。
 */
import {
  kitPropDefinition,
  type KitController,
  type KitPropDefinition,
  type KitProps,
} from '../../tools/kit'
import type { FlexStyleConfig } from './Flex.style'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Flex'

/** 一维界面排列的公开输入；横排和纵排均由 Flex 的样式配置指定。 */
export type FlexProps = KitProps<{
  $styleConfig: FlexStyleConfig
  controller: FlexController
}> & {
  // 自有输入
}

/** 这里只补充 Flex 自有的读取模式。 */
export type FlexPropDefinition = KitPropDefinition<{
  // 自有字段模式
}>

/** 公共协议与自有模式共同构成 Flex 的完整运行时定义。 */
export const flexPropDefinition: FlexPropDefinition = {
  ...kitPropDefinition,
}

/** 按已声明输入和原生字段模式提供控制，不接管子组件外观。 */
export interface FlexController extends KitController<{
  props: FlexProps
  propDefinition: FlexPropDefinition
}> {}

/**
 * Flex 的公共输入与实例控制声明。
 *
 * 渲染实现与样式解释分别由同名组件文件和样式文件承担。
 */
import type { KitController, KitProps } from '../../tools/kit'
import type { FlexStyleConfig } from './Flex.style'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Flex'

/** 一维界面排列的公开输入；横排和纵排均由 Flex 的样式配置指定。 */
export type FlexProps = KitProps<{
  props: FlexProps
  $styleConfig: FlexStyleConfig
  controller: FlexController
}>

/** 按字段控制 Flex 的输入。 */
export interface FlexController extends KitController<{ props: FlexProps }> {}

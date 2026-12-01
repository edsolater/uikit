/**
 * Description 的内容与公共节点协议。
 *
 * 声明说明输入和实例控制。
 *
 * 所属标题由调用方明确组合。
 */
import { kitPropDefinition, type KitProps, type KitPropDefinition, type KitController } from '../../tools/kit'

/** 组件身份。 */
export const componentName = 'Description'
/** 说明的公共输入。 */
export type DescriptionProps = KitProps<{ controller: DescriptionController }>
/** 说明沿用公共字段协议。 */
export type DescriptionPropDefinition = KitPropDefinition<{}>
/** 公共字段的读取声明。 */
export const descriptionPropDefinition: DescriptionPropDefinition = { ...kitPropDefinition }
/** 说明实例控制。 */
export interface DescriptionController extends KitController<{
  props: DescriptionProps
  propDefinition: DescriptionPropDefinition
}> {}

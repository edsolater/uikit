/**
 * Description 的内容与公共节点协议。
 *
 * 定义补充文字和控制该实例的属性。
 *
 * 所属标题由调用方明确组合。
 */
import { type KitProps, type KitController } from '../../tools/kit'

/** 组件身份。 */
export const componentName = 'Description'
/** 说明的公共输入。 */
export type DescriptionProps = KitProps<{
  controller: DescriptionController
}>
/** 说明实例控制。 */
export interface DescriptionController extends KitController<{ props: DescriptionProps }> {}

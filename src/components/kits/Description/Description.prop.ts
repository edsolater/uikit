/**
 * Description 的内容与公共节点协议。
 *
 * 声明说明输入和实例控制。
 *
 * 所属标题由调用方明确组合。
 */
import { type KitProps, type KitController } from '../../tools/kit'

/** 组件身份。 */
export const componentName = 'Description'
/** 说明的公共输入。 */
export type DescriptionProps = KitProps<{ props: DescriptionProps; controller: DescriptionController }>
/** 说明实例控制。 */
export interface DescriptionController extends KitController<{ props: DescriptionProps }> {}

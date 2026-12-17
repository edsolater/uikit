/** UIKit 应用根的公共输入与实例控制。 */
import { type KitController, type KitProps } from '../../tools/kit'

/** 组件固定身份。 */
export const componentName = 'UIKitRoot'

/** 公共节点输入与子内容交给同一个真实应用根。 */
export type UIKitRootProps = KitProps<{
  props: UIKitRootProps
  controller: UIKitRootController
}>

/** 应用根实例的公共输入控制。 */
export interface UIKitRootController extends KitController<{ props: UIKitRootProps }> {}

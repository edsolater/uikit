/** 基础主题边界的组件输入与实例控制。 */
import { kitPropDefinition, type KitController, type KitProps } from '../../tools/kit'

/** 组件固定身份。 */
export const componentName = 'BasicUikitTheme'

/** 使用公共节点输入与子内容显式采用默认主题。 */
export type BasicUikitThemeProps = KitProps<{
  controller: BasicUikitThemeController
}>

/** 主题不增加业务字段，沿用 Kit 公共声明。 */
export const basicUikitThemePropDefinition = { ...kitPropDefinition }

/** 主题实例的公共输入控制。 */
export interface BasicUikitThemeController extends KitController<{
  props: BasicUikitThemeProps
  propDefinition: typeof basicUikitThemePropDefinition
}> {}

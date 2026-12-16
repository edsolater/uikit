import { kitPropDefinition, type KitController, type KitPropDefinition, type KitProps } from '../../tools/kit'

export const componentName = 'Container'

/** 由外部布局分配空间，后代可直接查询行内尺寸。 */
export type ContainerProps = KitProps<{ controller: ContainerController }>
export const containerPropDefinition: KitPropDefinition<{}> = { ...kitPropDefinition }

export interface ContainerController extends KitController<{
  props: ContainerProps
  propDefinition: typeof containerPropDefinition
}> {}

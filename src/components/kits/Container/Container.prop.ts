import { type KitController, type KitProps } from '../../tools/kit'

export const componentName = 'Container'

/** 由外部布局分配空间，后代可直接查询行内尺寸。 */
export type ContainerProps = KitProps<{ props: ContainerProps; controller: ContainerController }>
export interface ContainerController extends KitController<{ props: ContainerProps }> {}

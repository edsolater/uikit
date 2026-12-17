import { type KitController, type KitProps } from '../../tools/kit'

export const componentName = 'Group'
export type GroupTag = 'div' | 'li'
export type GroupProps = KitProps<{ props: GroupProps; controller: GroupController; domTag: GroupTag }>
export interface GroupController extends KitController<{ props: GroupProps }> {}

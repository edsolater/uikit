import { kitPropDefinition, type KitController, type KitProps } from '../../tools/kit'

export const componentName = 'Group'
export type GroupTag = 'div' | 'li'
export type GroupProps = KitProps<{ controller: GroupController; domTag: GroupTag }>
export const groupPropDefinition = { ...kitPropDefinition }

export interface GroupController extends KitController<{
  props: GroupProps
  propDefinition: typeof groupPropDefinition
}> {}

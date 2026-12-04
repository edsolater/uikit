import { kitPropDefinition, type KitController, type KitProps } from '../../tools/kit'

export const componentName = 'Panel'

/** 辅助内容区使用固定的原生 aside，可用 label 说明内容用途。 */
export type PanelProps = Omit<KitProps<{ controller: PanelController; domTag: 'aside' }>, 'as'>

const { as: _as, ...panelPropDefinition } = kitPropDefinition

export { panelPropDefinition }

export interface PanelController extends KitController<{
  props: PanelProps
  propDefinition: typeof panelPropDefinition
}> {}

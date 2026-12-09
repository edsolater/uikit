import { kitPropDefinition, type KitController, type KitProps } from '../../tools/kit'

export const componentName = 'Main'

/** 页面主要内容使用固定的原生 main。 */
export type MainProps = Omit<KitProps<{ controller: MainController; domTag: 'main' }>, 'as'>

const { as: _as, ...mainPropDefinition } = kitPropDefinition

export { mainPropDefinition }

export interface MainController extends KitController<{
  props: MainProps
  propDefinition: typeof mainPropDefinition
}> {}

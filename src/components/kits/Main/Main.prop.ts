import { type KitController, type KitProps } from '../../tools/kit'

export const componentName = 'Main'

/** 页面主要内容使用固定的原生 main。 */
export type MainProps = Omit<KitProps<{ props: MainProps; controller: MainController; domTag: 'main' }>, 'as'>

export interface MainController extends KitController<{ props: MainProps }> {}

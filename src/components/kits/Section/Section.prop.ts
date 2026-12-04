import { kitPropDefinition, type KitController, type KitProps } from '../../tools/kit'

export const componentName = 'Section'

/** 主题章节使用固定的原生 section，可用 label 提供区域名称。 */
export type SectionProps = Omit<KitProps<{ controller: SectionController; domTag: 'section' }>, 'as'>

const { as: _as, ...sectionPropDefinition } = kitPropDefinition

export { sectionPropDefinition }

export interface SectionController extends KitController<{
  props: SectionProps
  propDefinition: typeof sectionPropDefinition
}> {}

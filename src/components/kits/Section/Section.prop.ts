import { type KitController, type KitProps } from '../../tools/kit'

export const componentName = 'Section'

/** 主题章节使用固定的原生 section，可用 label 提供区域名称。 */
export type SectionProps = Omit<KitProps<{ props: SectionProps; controller: SectionController; domTag: 'section' }>, 'as'>

export interface SectionController extends KitController<{ props: SectionProps }> {}

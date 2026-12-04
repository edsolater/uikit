import {
  kitPropDefinition,
  type KitController,
  type KitPropDefinition,
  type KitProps,
} from '../../tools/kit'

/** 组件身份，由 Kit 与样式共同使用。 */
export const componentName = 'Content'

/** 内容排版可用于无特定语义的根、文章、章节和辅助区域。 */
export type ContentTag = 'div' | 'article' | 'section' | 'aside'

/** 普通内容容器及其原生节点输入。 */
export type ContentProps = KitProps<{
  controller: ContentController
  domTag: ContentTag
}>

/** 内容容器沿用 Kit 的公共字段读取方式。 */
export const contentPropDefinition: KitPropDefinition<{}> = { ...kitPropDefinition }

/** 内容实例的公共输入控制。 */
export interface ContentController extends KitController<{
  props: ContentProps
  propDefinition: typeof contentPropDefinition
}> {}

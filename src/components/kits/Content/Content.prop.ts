import {
  type KitController,
  type KitProps,
} from '../../tools/kit'

/** 组件身份，由 Kit 与样式共同使用。 */
export const componentName = 'Content'

/** 普通流可以承载页面主体、文章、章节、辅助区域及无序列表。 */
export type ContentTag = 'div' | 'main' | 'article' | 'section' | 'aside' | 'ul'

/** 普通内容容器及其原生节点输入。 */
export type ContentProps = KitProps<{
  props: ContentProps
  controller: ContentController
  domTag: ContentTag
}>

/** 内容实例的公共输入控制。 */
export interface ContentController extends KitController<{ props: ContentProps }> {}

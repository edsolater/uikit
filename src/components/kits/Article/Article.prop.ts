/**
 * Article 的输入与实例控制声明。
 *
 * 固定 article 根，保留独立正文的内容与原生节点声明。
 *
 * 渲染行为由同名组件实现，样式仍归所属样式文件。
 */

import {
  type KitProps,
  type KitController,
} from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Article'

/** Article 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type ArticleProps = Omit<
  KitProps<{ props: ArticleProps; controller: ArticleController; domTag: 'article' }>,
  'as'
> & {
  // 自有输入
}

/** 正文实例的原生输入控制。 */
export interface ArticleController extends KitController<{ props: ArticleProps }> {}

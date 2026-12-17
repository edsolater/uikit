/**
 * Heading 的输入与实例控制声明。
 *
 * 明确标题层级和原生根，定位 ID 由实际文字维护。
 *
 * 渲染行为由同名组件实现，样式仍归所属样式文件。
 */

import type { Source } from '@/foundation'
import { type KitProps, type KitController } from '../../tools/kit'
import type { PivProps } from '../../Piv/Piv'
import type { NestingLevel } from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Heading'

/** 标题的语义层级。 */
export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6

/** 标题的原生根标签。 */
export type HeadingTag = `h${HeadingLevel}`

/** Heading 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type HeadingProps = Omit<KitProps<{ props: HeadingProps; controller: HeadingController; domTag: HeadingTag | 'a' }>, 'as' | 'id'> & {
  /**
   * 通常省略，使用默认的 auto。沿用最近 Content 的层级，独立使用为一级，最高六级。
   * 只有用户明确指定固定层级时才传数字。Agent 不得自行指定 level，层级异常时检查内容归属与嵌套。
   */
  level?: Source<NestingLevel<HeadingLevel> | undefined>
  /** 附属于本板块标题的补充说明。 */
  description?: PivProps['children']
}

/** 控制标题内容与原生输入；层级只在创建时选择标签。 */
export interface HeadingController extends KitController<{ props: HeadingProps }> {}

/** 内容标题与界面标题共用输入。 */
export type TitleProps = HeadingProps

/** 内容标题与界面标题共用控制器。 */
export type TitleController = HeadingController

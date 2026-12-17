/**
 * Text 的输入与实例控制声明。
 *
 * 保留文字来源、行内与重要性快捷，以及原生标签逃生入口。
 *
 * 渲染行为由同名组件实现，样式仍归所属样式文件。
 */
import type { Source } from '@/foundation'
import type { TextStyleConfig } from './Text.style'
import type { PivSupportedElementTag } from '../../Piv/domMap'

import {
  type KitProps,
  type KitController,
} from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Text'

/** Text 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type TextProps = KitProps<{
  props: TextProps
  $styleConfig: TextStyleConfig
  controller: TextController
  domTag: PivSupportedElementTag
}> & {
  /** 文字用途与语气；hint 为辅助说明和操作提示，自带字号与配色。 */
  tone?: Source<'normal' | 'hint' | 'warning' | 'result' | undefined>
  /** 行内文字使用原生 span，省略时为段落。 */
  inline?: Source<boolean | undefined>
  /** 表达原生重要性；显式 as 优先，其次 strong，再其次 inline。 */
  strong?: Source<boolean | undefined>
}

/** 控制文字与原生输入，语义标签仅在创建时选择。 */
export interface TextController extends KitController<{ props: TextProps }> {}

/**
 * Text 的输入、字段协议与实例控制声明。
 *
 * 保留文字来源、行内与重要性快捷，以及原生标签逃生入口。
 *
 * 渲染行为由同名组件实现，样式仍归所属样式文件。
 */
import type { Source } from '@/foundation'
import type { TextStyleConfig } from './Text.style'
import type { PivSupportedElementTag } from '../../Piv/domMap'

import {
  kitPropDefinition,
  type KitProps,
  type KitPropDefinition,
  type KitController,
} from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Text'

/** Text 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type TextProps = Omit<
  KitProps<{
    $styleConfig: TextStyleConfig
    controller: TextController
    domTag: PivSupportedElementTag
  }>,
  'children'
> & {
  children?: Source<string | number | undefined>
  /** 文字用途与语气；hint 为辅助说明和操作提示，自带字号与配色。 */
  tone?: Source<'normal' | 'hint' | 'warning' | 'result' | undefined>
  /** 行内文字使用原生 span，省略时为段落。 */
  inline?: boolean
  /** 表达原生重要性；显式 as 优先，其次 strong，再其次 inline。 */
  strong?: boolean
}

/** 自有输入的读取方式；公共字段沿用 Kit 协议。 */
const textOwnPropDefinition = {
  inline: 'untracked-value',
  strong: 'untracked-value',
  tone: 'source',
} as const

/** 自有读取模式与公共协议共同组成完整字段契约。 */
export type TextPropDefinition = KitPropDefinition<typeof textOwnPropDefinition>

/** 与类型契约对应的完整运行时字段定义。 */
export const textPropDefinition: TextPropDefinition = {
  ...kitPropDefinition,
  ...textOwnPropDefinition,
}

/** 控制文字与原生输入，语义标签仅在创建时选择。 */
export interface TextController extends KitController<{
  props: TextProps
  propDefinition: TextPropDefinition
}> {}

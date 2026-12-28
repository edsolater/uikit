/**
 * Link 的输入与实例控制声明。
 *
 * 表达导航目标和另开页面语义。
 *
 * 渲染行为由同名组件实现，样式仍归所属样式文件。
 */
import type { JSX } from '@/foundation'
import type { ClickableController } from '../../plugins/kits/clickable/clickable'

import {
  type KitProps,
  type KitController,
} from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Link'

/** Link 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type LinkProps = KitProps<{
  controller: LinkController
  domTag: 'a'
  children?: JSX.Element
  props: {
    /** 必填。导航目标。 */
    href: string
    /** 当前是否另开标签页；来源为空或为 false 时沿用原生导航。 */
    openInNewTab?: boolean
  }
}>

/** 控制导航目标及原生链接输入。 */
export interface LinkController extends KitController<{ props: LinkProps }>, Pick<ClickableController, 'click'> {}

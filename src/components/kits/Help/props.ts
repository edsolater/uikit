/**
 * Help 的输入与实例控制声明。
 *
 * 描述帮助内容、入口文字与可访问名称。
 *
 * 渲染行为由同名组件实现，样式仍归所属样式文件。
 */
import type { TooltipController } from '../../plugins/kits/tooltip/tooltip'
import type { JSXable } from '../../tools/toJSX'
import {
  type KitProps,
  type KitController,
} from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Help'

/** Help 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type HelpProps = KitProps<{
  controller: HelpController
  domTag: 'button'
  props: {
    tooltip?: JSXable
    /** 替换默认问号的显示内容，不放入另一个交互控件。 */
    trigger?: JSXable
  }
}>

/** 控制帮助内容、触发文字与可访问名称。 */
export interface HelpController extends KitController<{ props: HelpProps }> {
  /** 显示或隐藏当前帮助说明。 */
  show: TooltipController['showPopover']
  hide: TooltipController['hidePopover']
}

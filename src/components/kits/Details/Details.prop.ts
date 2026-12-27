/**
 * Details 的输入与实例控制声明。
 *
 * 聚合摘要、展开来源与原生 details 的实例能力。
 *
 * 组件保留原生展开行为，正文布局由调用方组合的基础组件拥有。
 */
import type { JSX } from '@/foundation'
import type { JSXable } from '../../tools/toJSX'
import {
  type KitProps,
  type KitController,
} from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Details'

/** Details 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type DetailsProps = KitProps<{
  controller: DetailsController
  domTag: 'details'
  children?: JSX.Element
  props: {
    /** 必填。展开和收起时均可见的摘要。 */
    summary: JSXable
    /** 省略时初始展开，传入 false 时初始收起。 */
    open?: boolean
    /**
     * 通知展开状态变化。
     * @param open - 切换后是否展开
     */
    onToggle?: (open: boolean) => void
  }
}>

/** 控制摘要和展开输入，并保留原生节点能力。 */
export interface DetailsController extends KitController<{ props: DetailsProps }> {
  /** 展开正文，状态变化时触发原生 toggle 通知。 */
  open(): void
  /** 收起正文，状态变化时触发原生 toggle 通知。 */
  close(): void
}

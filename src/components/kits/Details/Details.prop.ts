/**
 * Details 的输入与实例控制声明。
 *
 * 聚合摘要、展开来源与原生 details 的实例能力。
 *
 * 组件保留原生展开行为，正文布局由调用方组合的基础组件拥有。
 */
import type { Source, JSX } from '@/foundation'
import type { PivProps } from '../../Piv/Piv'
import {
  type KitProps,
  type KitController,
} from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Details'

/** Details 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type DetailsProps = KitProps<{
  props: DetailsProps
  controller: DetailsController
  domTag: 'details'
  children?: Source<JSX.Element>
}> & {
  summary: PivProps['children']
  /** 省略时初始展开，传入 false 时初始收起。 */
  open?: Source<boolean | undefined>
  onToggle?: Source<((open: boolean) => void) | undefined>
}

/** 控制摘要和展开输入，并保留原生节点能力。 */
export interface DetailsController extends KitController<{ props: DetailsProps }> {}

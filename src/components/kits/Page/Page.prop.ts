/**
 * Page 的输入与实例控制声明。
 *
 * 聚合页面标题、副标题、动作与主要内容。
 *
 * 渲染行为由同名组件实现，样式仍归所属样式文件。
 */
import type { JSX } from '@/foundation'
import type { PageStyleConfig } from './Page.style'

import {
  type KitProps,
  type KitController,
} from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Page'

/** Page 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type PageProps = KitProps<{
  $styleConfig: PageStyleConfig
  controller: PageController
  domTag: 'main'
  children?: JSX.Element
  props: {
    title?: string
    /** 可见副标题，保持正文语义，不用作结构查看元数据。 */
    subtitle?: string
    actions?: JSX.Element
  }
}>

/** 控制页面标题、副标题、动作与正文输入。 */
export interface PageController extends KitController<{ props: PageProps }> {}

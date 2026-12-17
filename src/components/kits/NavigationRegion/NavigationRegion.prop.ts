/**
 * NavigationRegion 的输入与实例控制声明。
 *
 * 以区域名称和子内容共同表达导航范围。
 *
 * 渲染行为由同名组件实现，样式仍归所属样式文件。
 */
import type { Source, JSX } from '@/foundation'

import {
  type KitProps,
  type KitController,
} from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'NavigationRegion'

/** NavigationRegion 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type NavigationRegionProps = Omit<KitProps<{
  props: NavigationRegionProps
  controller: NavigationRegionController
  domTag: 'nav'
  children?: JSX.Element
}>, 'label'> & {
  label: Source<string>
}

/** 控制导航区域名称、内容与原生节点输入。 */
export interface NavigationRegionController extends KitController<{ props: NavigationRegionProps }> {}

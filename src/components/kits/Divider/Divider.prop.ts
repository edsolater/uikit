/**
 * Divider 的公共输入和实例控制声明。
 *
 * 固定原生内容分隔语义，沿用 Kit 的节点与定位输入。
 *
 * 分隔作为独立节点出现，由调用方选择插入位置。
 */
import { kitPropDefinition, type KitController, type KitProps } from '../../tools/kit'

/** 组件名称供渲染与样式共同引用。 */
export const componentName = 'Divider'

/** 内容分隔使用固定原生根和空内容结构。 */
export type DividerProps = Omit<KitProps<{ controller: DividerController; domTag: 'hr' }>, 'as' | 'children'>

/** 只保留适用于分隔节点的公共字段。 */
const { as: _as, children: _children, ...dividerPropDefinition } = kitPropDefinition

export { dividerPropDefinition }

/** 管理当前分隔节点的公共输入。 */
export interface DividerController extends KitController<{
  props: DividerProps
  propDefinition: typeof dividerPropDefinition
}> {}

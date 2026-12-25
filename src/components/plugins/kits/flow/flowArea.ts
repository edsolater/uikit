/**
 * 这是容器划定独立排版区域的插件。
 *
 * 管理容器与布局的关联，让后代找到最近的区域，并向外层提供分组和分隔线的响应式列表。
 *
 * 同一页面可以有多个工作区，各自管理自己的成员和布局生命周期。
 */
import { createState, getOwner } from '@/foundation'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { createLayout } from './layout'
import type { FlowGroup, FlowDivider, FlowAreaController, FlowAreaOptions } from './bindings'
import './flow.style'

const layouts = new WeakMap<Element, ReturnType<typeof createLayout>>()

/**
 * 查找宿主原位置所属的排版区域。
 * @param host - 尚未移入布局的内容节点
 * @returns 最近祖先区域的布局，找不到时返回空值
 */
export function findLayout(host: HTMLElement) {
  const area = host.parentElement?.closest('[data-plugin~="flow-area"]')
  return area && layouts.get(area)
}

/** 将容器中的 flow 宿主交给同一个排版区域。 */
export const flowArea = createInactivePlugin<FlowAreaOptions, FlowAreaController>({
  name: 'flow-area',
  // 让区域实例随容器绑定创建和释放。
  pluginCore({ addProps, pluginOptions }) {
    const owner = getOwner()
    const groups = createState<FlowGroup[]>([])
    const dividers = createState<FlowDivider[]>([])
    addProps({
      // 以容器节点关联布局，供后代查找。
      domRef: area => {
        const layout = createLayout(area, owner, pluginOptions, { groups, dividers })
        layouts.set(area, layout)
        return () => {
          layouts.delete(area)
          layout.dispose()
        }
      },
    })
    return { groups, dividers }
  },
})

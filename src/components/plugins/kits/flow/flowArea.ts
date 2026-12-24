import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { createLayout } from './dockview'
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
export const flowArea = createInactivePlugin({
  name: 'flow-area',
  // 让区域实例随容器绑定创建和释放。
  pluginCore({ addProps }) {
    addProps({
      // 以容器节点关联布局，供后代查找。
      domRef: area => {
        const layout = createLayout(area)
        layouts.set(area, layout)
        return () => {
          layouts.delete(area)
          layout.dispose()
        }
      },
    })
    return {}
  },
})

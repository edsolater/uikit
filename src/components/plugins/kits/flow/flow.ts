/**
 * 这是单份内容接入可拖动布局的插件。
 *
 * 宿主挂载时，用外层给定的标识向最近的区域登记原节点，卸载时撤销登记。
 *
 * 已有组件可以直接参与排版，内容的创建和销毁仍由原模板控制。
 */
import { getOwner, onMount } from '@/foundation'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { findLayout } from './flowArea'

export interface FlowOptions {
  /** 区域内唯一的内容标识，名称和呈现由外部决定。 */
  id: string
}

/** 将原有内容登记到最近的排版区域。 */
export const flow = createInactivePlugin<FlowOptions, object>({
  name: 'flow',
  // 内容挂载后登记，随绑定清理撤销登记。
  pluginCore({ addProps, pluginOptions }) {
    const owner = getOwner()
    addProps({
      // 等宿主插入父容器后再查找区域。
      domRef: host => {
        onMount(() => findLayout(host)?.add(host, pluginOptions.id, owner))
      },
    })
    return {}
  },
})

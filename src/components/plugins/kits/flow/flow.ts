import { onMount } from '@/foundation'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { findLayout } from './flowArea'

export interface FlowOptions {
  /** 标签上显示的名称。 */
  title: string
}

/** 将原有内容宿主登记为最近排版区域中的一个标签。 */
export const flow = createInactivePlugin<FlowOptions, object>({
  name: 'flow',
  // 内容挂载后登记，随绑定清理撤销登记。
  pluginCore({ addProps, pluginOptions }) {
    addProps({
      // 等宿主插入父容器后再查找区域。
      domRef: host => {
        onMount(() => findLayout(host)?.add(host, pluginOptions.title))
      },
    })
    return {}
  },
})

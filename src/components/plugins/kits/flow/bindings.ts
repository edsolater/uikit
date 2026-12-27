/**
 * 这里定义排版区域与外层界面之间的接入契约。
 *
 * 把拖放能力交给外层指定的手柄和插槽，为分隔组件提供方向语义，并在插槽更换时交接原内容和滚动位置。
 *
 * 外层可以换用标签或普通标题，用户仍能回到原来的内容和阅读位置。
 */
import { onMount, source, type JSX, type Source } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { createInactivePlugin, type PluginInput } from '../../tools/createInactivePlugin'

export interface FlowMember {
  id: string
  handle: PluginInput
  slot: PluginInput
}

export interface FlowGroup {
  members: Source<readonly FlowMember[]>
  /**
   * 将外层创建的界面挂入当前分区。
   * @param view - 由当前模板创建的界面
   * @returns 原位置不重复渲染内容
   */
  mount: (view: JSX.Element) => null
}

export interface FlowAreaOptions {
  /** 默认显示淡分隔线和拖动提示。设为 false 时保留交互，关闭内置外观。 */
  feedback?: boolean
  /**
   * 在拆分时创建分隔组件。
   * @param divider - 分隔方向和供自定义组件接入分隔语义的插件
   * @returns 占据分隔位置的界面，返回 null 时不提供拖动热区
   */
  renderDivider?: (divider: FlowDivider) => JSX.Element
}

export interface FlowAreaController {
  groups: Source<readonly FlowGroup[]>
  dividers: Source<readonly FlowDivider[]>
}

/** 外层按方向选择分隔组件。区域负责整个热区的拖动。 */
export interface FlowDivider {
  orientation: 'vertical' | 'horizontal'
  plugin: PluginInput
}

/** 外部控件承接分隔语义和方向属性，视觉尺寸不限制鼠标热区。 */
export const flowDivider = createInactivePlugin<{ orientation: FlowDivider['orientation'] }, object>({
  name: 'flow-resize',
  // 与默认热区采用相同的方向语义。
  pluginCore({ addProps, pluginOptions }) {
    addProps({ htmlProps: { 'role': 'separator', 'aria-orientation': pluginOptions.orientation } })
    return {}
  },
})

/** 外部把它挂在哪个控件上，哪个控件就成为拖动起点。 */
export const flowHandle = createInactivePlugin<
  { id: string; feedback: boolean; drag: PluginInput; drop: PluginInput; dragging: Source<boolean> },
  object
>({
  name: 'flow-handle',
  // 使用内容标识，控件文案与 DOM 排列不参与归属判断。
  pluginCore({ addProps, pluginOptions }) {
    addProps({
      use: [pluginOptions.drag, pluginOptions.drop],
      style: declareTokenStyles({
        'flow-feedback': pluginOptions.feedback ? 1 : 0,
        'flow-dragging': source(pluginOptions.dragging, value => value ? 1 : 0),
      }),
      htmlProps: {
        'data-flow-dragging': pluginOptions.dragging,
        'data-flow-value': pluginOptions.id,
        'data-flow-feedback': pluginOptions.feedback ? 'on' : undefined,
      },
    })
    return {}
  },
})

/** 插槽随外部界面挂载，承接已有内容和跨组前的阅读位置。 */
export const flowSlot = createInactivePlugin<{ host: HTMLElement; drop: PluginInput }, object>({
  name: 'flow-slot',
  // 单独保留内容与滚动容器的位置，隐藏时不能从布局框重新读取。
  pluginCore({ addProps, pluginOptions: { host, drop: drop_ } }) {
    const slotScroll = { left: 0, top: 0 }
    const hostScroll = { left: 0, top: 0 }
    addProps({
      use: drop_,
      // 等外层插槽接入文档后再交接宿主。
      domRef: slot =>
        onMount(
          // 移动节点时保留原组件实例。切换外层界面时同样归还原宿主。
          () => {
            const anchor = document.createComment('flow-content')
            host.before(anchor)
            slot.moveBefore(host, null)
            // 外部选择可能在本次挂载完成后才使插槽可见。
            let pending: ResizeObserver | undefined
            /** 插槽首次可见时恢复阅读位置，随后停止观察。 */
            const restoreScroll = () => {
              if (!slot.getClientRects().length) return
              pending?.disconnect()
              slot.scrollTo(slotScroll)
              host.scrollTo(hostScroll)
            }
            if (hostScroll.left || hostScroll.top || slotScroll.left || slotScroll.top) {
              pending = new ResizeObserver(restoreScroll)
              pending.observe(slot)
              restoreScroll()
            }

            /** 滚动时记录实际位置，隐藏内容的布局读数不参与覆盖。 */
            const rememberScroll = () => {
              if (!slot.getClientRects().length) return
              slotScroll.left = slot.scrollLeft
              slotScroll.top = slot.scrollTop
              hostScroll.left = host.scrollLeft
              hostScroll.top = host.scrollTop
            }
            slot.addEventListener('scroll', rememberScroll, true)
            return () => {
              pending?.disconnect()
              slot.removeEventListener('scroll', rememberScroll, true)
              if (host.parentElement === slot) anchor.replaceWith(host)
              else anchor.remove()
            }
          },
        ),
    })
    return {}
  },
})

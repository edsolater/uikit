/**
 * 这里把用户的拖动转换为排版操作。
 *
 * 内容拖放复用 UIKit 的来源和接收能力，预览落点并在松开时提交移动。拖动分隔线时连续调整比例，取消时恢复。
 *
 * 移动内容和调整尺寸的生效时机不同，用户可以在松手前确认位置或撤回调整。
 */
import { clamp, removeItem } from '@edsolater/fnkit'
import { val } from '@/foundation'
import { cssTokenName } from '@/style-system'
import { drop as dropDirection, firstTrack, secondTrack } from './flow.style'
import { configPlugin } from '../../tools/configPlugin'
import { createInactivePlugin, type PluginCoreContext } from '../../tools/createInactivePlugin'
import { draggablePluginCore, type DraggableOptions } from '../dragAndDrop/draggable/draggable'
import { droppablePluginCore, type DroppableOptions } from '../dragAndDrop/droppable/droppable'
import type { InternalDropContext } from '../dragAndDrop/droppable/dropContext'
import { dragGesture } from '../dragGesture/dragGesture'
import type { Edge, Group } from './layout'
import type { FlowMember } from './bindings'

/**
 * 按相对距离判断最近的边，中央区域用于合并。
 * @param panel - 当前组的可见面板
 * @param event - 指针当前位置
 * @returns 命中的边，中央返回空值
 * @example
 * edgeAt(panel, event) // 在左边缘中点返回 left
 */
function edgeAt(panel: Element, event: PointerEvent): Edge | undefined {
  const rect = panel.getBoundingClientRect()
  const x = (event.clientX - rect.left) / rect.width
  const y = (event.clientY - rect.top) / rect.height
  const distance = Math.min(x, 1 - x, y, 1 - y)
  if (distance > 0.25) return
  if (distance === x) return 'left'
  if (distance === 1 - x) return 'right'
  return distance === y ? 'top' : 'bottom'
}

/**
 * 每个区域共享一个拖放身份，每个手柄和插槽独立管理自己的会话。
 * @param groups - 当前分组和对应的界面节点
 * @param move - 松开后提交排版变化
 * @returns 为成员配置来源和两种接收位置的入口
 * @example
 * const { draggable, receive } = areaDrag(groups, move) // 只在这片区域内互相接收
 */
export function areaDrag(
  groups: Map<Element, Group>,
  move: (source: Group, entry: FlowMember, target: Group, place: Edge | number) => void,
) {
  const id = {}
  const draggable = createInactivePlugin({
    name: 'draggable',
    // 来源只向本区域交付。
    pluginCore(context: PluginCoreContext<DraggableOptions>) {
      context.id = id
      return draggablePluginCore(context)
    },
  })
  const droppable = createInactivePlugin({
    name: 'droppable',
    // 手柄和正文共用区域身份。
    pluginCore(context: PluginCoreContext<DroppableOptions>) {
      context.id = id
      return droppablePluginCore(context)
    },
  })

  /**
   * 由拖放插件命中具体控件，排版层只判断相对位置。
   * @param context - 已匹配本区域的拖放
   * @param handle - 手柄接收重排，插槽接收拆分与合并
   * @returns 有效落点与预览标记，无法放入时返回 undefined
   * @example
   * destination(context, false) // 在正文边缘得到分区方向
   */
  function destination(context: InternalDropContext, handle: boolean) {
    const { source: origin, target: node, event, payload } = context
    const source = groups.get(origin.closest('.flow-group')!)
    const target = groups.get(node.closest('.flow-group')!)
    if (!source || !target) return
    const entry = val(source.items).find(item => item.id === payload)
    if (!entry || (source === target && val(source.items).length === 1)) return
    if (handle) {
      const rect = node.getBoundingClientRect()
      const after = event.clientX >= rect.left + rect.width / 2
      const index = removeItem(val(target.items), entry).findIndex(item => item.id === node.dataset.flowValue)
      return { source, entry, target, place: index + Number(after), marker: node, side: after ? 'after' : 'before' }
    }
    const edge = edgeAt(node, event)
    if (!edge && source === target) return
    return {
      source,
      entry,
      target,
      place: edge ?? val(target.items).length,
      marker: target.element,
      side: edge ?? 'center',
    }
  }

  /**
   * 离开、取消或放下时同步撤回预览。
   * @param handle - 是否在手柄上接收
   * @returns 对应节点的接收插件
   * @example
   * const slotDrop_ = receive(false) // 在内容上预览分区
   */
  function receive(handle: boolean) {
    let marker: HTMLElement | undefined
    return configPlugin(droppable, {
      accepts: context => context.kind === 'internal' && !!destination(context, handle),
      // 在当前可接收位置绘制提示，失去落点时撤销。
      onPreview: context => {
        const drop = context && destination(context, handle)
        if (marker && marker !== drop?.marker) {
          marker.removeAttribute('data-flow-drop')
          marker.style.removeProperty(cssTokenName(dropDirection))
        }
        marker = drop?.marker
        if (drop) {
          drop.marker.dataset.flowDrop = drop.side
          drop.marker.style.setProperty(cssTokenName(dropDirection), drop.side)
        }
      },
      // 按松开时的位置调整布局。
      onDrop: context => {
        if (context.kind !== 'internal') return
        const drop = destination(context, handle)
        if (drop) move(drop.source, drop.entry, drop.target, drop.place)
      },
    }).plugin
  }
  return { draggable, receive }
}

/**
 * 沿分割轴调整相邻子树的占比，留出可再次操作的空间。
 * @param divider - 两个区域之间的操作热区
 * @param start - 起拖点，宽手柄也按实际位移调整
 * @param horizontal - 两个分区是否左右排列
 * @returns 调整、确认和还原比例的动作
 * @example
 * resize(divider, down, true).move(moveEvent) // 起拖点移动十像素，分隔线同步移动
 */
function resize(divider: HTMLElement, start: PointerEvent, horizontal: boolean) {
  const branch = divider.closest<HTMLElement>('.flow-split')!
  const size = horizontal ? 'width' : 'height'
  const axis = horizontal ? 'clientX' : 'clientY'
  const first = branch.firstElementChild!.getBoundingClientRect()[size]
  const available = first + branch.lastElementChild!.getBoundingClientRect()[size]
  const setRatio = (ratio: number) => {
    branch.style.setProperty(cssTokenName(firstTrack), ratio + 'fr')
    branch.style.setProperty(cssTokenName(secondTrack), 1 - ratio + 'fr')
  }
  const move = (event: PointerEvent) => setRatio(clamp(0.1, (first + event[axis] - start[axis]) / available, 0.9))
  return { move, end: move, cancel: () => setRatio(first / available) }
}

/**
 * 将手势直接绑定到分隔热区。
 * @param horizontal - 两个分区是否左右排列
 * @returns 调整尺寸的插件
 * @example
 * const resize_ = resizeGesture(true) // 调整这一对左右分区
 */
export function resizeGesture(horizontal: boolean) {
  let action: ReturnType<typeof resize>
  return configPlugin(dragGesture, {
    canStart(event, divider) {
      action = resize(divider, event, horizontal)
      return true
    },
    onMove: ({ event }) => action.move(event),
    onEnd: ({ event }) => action.end(event),
    onCancel: () => action.cancel(),
  }).plugin
}

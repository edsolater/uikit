/**
 * 这里管理一个区域内的成员顺序和分区结构。
 *
 * 根据成员登记、退出和已确认的落点更新分组，拆分时创建对应的分隔区域，合并时释放空组和多余的分隔组件。
 *
 * 局部排版变化需要保留其他分区和原有内容，外层可以继续使用未受影响的界面。
 */
import { find, insertAt, removeItem } from '@edsolater/fnkit'
import { declareTokenStyles } from '@/style-system'
import { Piv, type PivProps } from '../../../Piv/Piv'
import { areaDrag, resizeGesture } from './gesture'
import { createComponent, createRoot, createState, getOwner, insert, runWithOwner, val, type State } from '@/foundation'
import { configPlugin } from '../../tools/configPlugin'
import {
  flowDivider,
  flowHandle,
  flowSlot,
  type FlowAreaOptions,
  type FlowDivider,
  type FlowGroup,
  type FlowMember,
} from './bindings'

export type Edge = 'left' | 'right' | 'top' | 'bottom'
export type Group = ReturnType<typeof createGroup>

/**
 * 通过 Piv 接入宿主和插件，取得供布局移动的原节点。
 * @param props - 布局角色与交互声明
 * @returns Piv 创建的布局宿主
 * @example
 * const root = layoutHost({class:'flow-layout'}) // 保留节点引用供拆分使用
 */
function layoutHost(props: PivProps) {
  let element!: HTMLElement
  createComponent(Piv, {
    ...props,
    domRef: node => {
      element = node
    },
  })
  return element
}

/**
 * 分组只提供成员和区域绑定。外层管理选择状态、名称和操作控件。
 * @param dispose - 分组退出时释放作用域
 * @param feedback - 是否显示落点预览
 * @returns 内部定位节点，以及外层消费的分组能力
 * @example
 * const group = createRoot(dispose => createGroup(dispose, true)) // 新组没有预设的界面和成员
 */
function createGroup(dispose: () => void, feedback: boolean) {
  const element = layoutHost({
    class: 'flow-group',
    style: declareTokenStyles({ 'flow-feedback': feedback ? 1 : 0 }),
    htmlProps: { 'data-flow-feedback': feedback ? 'on' : undefined },
  })
  const items = createState<FlowMember[]>([])
  const controller: FlowGroup = {
    members: items,
    // 模板持有节点，分区只提供挂载位置。
    mount(view) {
      insert(element, view)
      return null
    },
  }
  return { element, items, controller, dispose }
}

/**
 * 在命中的组外插入一次分割，保留原组及其子树。
 * @param target - 要拆分的组
 * @param edge - 新组所在的边
 * @param added - 新加入的组
 * @param options - 外层提供的分隔组件和反馈设置
 * @returns 分割节点和外层可替换的分隔线
 * @example
 * split(current, 'left', notes, {}) // 笔记在当前组左侧
 */
function split(target: HTMLElement, edge: Edge, added: HTMLElement, options: FlowAreaOptions) {
  const horizontal = edge === 'left' || edge === 'right'
  const orientation = horizontal ? 'vertical' : 'horizontal'
  /** 新分割的排列轴，分隔线沿另一轴延伸。 */
  const axis = horizontal ? 'x' : 'y'
  const branch = layoutHost({
    class: 'flow-split',
    style: declareTokenStyles({ 'flow-axis': axis }),
    htmlProps: { 'data-axis': axis },
  })
  const controller: FlowDivider = { orientation, plugin: configPlugin(flowDivider, { orientation }).plugin }
  const resize_ = resizeGesture(horizontal)
  /** 只有使用默认分隔线时才显示细线。 */
  const feedback = !options.renderDivider && options.feedback
  const divider = layoutHost({
    class: 'flow-divider',
    use: options.renderDivider ? resize_ : [resize_, controller.plugin],
    style: declareTokenStyles({ 'flow-feedback': feedback ? 1 : 0 }),
    htmlProps: { 'data-flow-feedback': feedback ? 'on' : undefined },
    children: options.renderDivider?.(controller),
  })
  target.before(branch)
  const first = edge === 'left' || edge === 'top'
  branch.append(...(first ? [added, divider] : [divider, added]))
  branch.moveBefore(target, first ? null : divider)
  return { branch, controller }
}

/**
 * 在容器内管理分区与成员，将分组变化交给外层组件。
 * @param area - 接入区域插件的容器
 * @param owner - 配置区域时的作用域
 * @param options - 外层选择的操作反馈和分隔组件
 * @param views - 外部控制器读取的分组和分隔线列表
 * @returns 内容登记、分割、移动和释放操作
 * @example
 * const layout = createLayout(area, getOwner(), {}, views)
 * layout.add(record, 'record',getOwner()) // 外部收到包含记录的分组
 */
export function createLayout(
  area: HTMLElement,
  owner: ReturnType<typeof getOwner>,
  options: FlowAreaOptions,
  views: { groups: State<FlowGroup[]>; dividers: State<FlowDivider[]> },
) {
  const root = layoutHost({ class: 'flow-layout' })
  area.append(root)
  const groups = new Map<Element, Group>()
  const { feedback = true, renderDivider } = options
  const dividers = new Map<
    Element,
    {
      controller: FlowDivider
      /** 对应的分割消失时释放外层创建的分隔组件。 */
      dispose: () => void
    }
  >()
  /** 仅向模板公开分隔信息，作用域由对应的分割节点管理。 */
  const publishDividers = () => {
    views.dividers.set(Array.from(dividers.values(), item => item.controller))
  }

  /** 同步仍存续的分组，保留其他分组的身份。 */
  const publishGroups = () => {
    views.groups.set(Array.from(groups.values(), group => group.controller))
  }

  /**
   * 创建独立的分区作用域。
   * @returns 新分组
   */
  function group() {
    const created = runWithOwner(owner, () => createRoot(dispose => createGroup(dispose, feedback)))
    groups.set(created.element, created)
    publishGroups()
    return created
  }

  /**
   * 移除成员。组空时将分隔线另一侧的子树提升一级。
   * @param source - 原分组
   * @param entry - 退出的成员
   * @example
   * remove(left, notes) // 左侧清空时右侧接管全部空间
   */
  function remove(source: Group, entry: FlowMember) {
    const remaining = removeItem(val(source.items), entry)
    if (remaining.length) {
      source.items.set(remaining)
      return
    }
    groups.delete(source.element)
    publishGroups()
    const parent = source.element.parentElement!
    if (parent === root) source.element.remove()
    else {
      // Piv 卸载时可能已撤回类名，按网格两端的位置保留另一棵子树。
      const sibling = parent.firstElementChild === source.element ? parent.lastElementChild : parent.firstElementChild
      parent.parentElement!.moveBefore(sibling!, parent)
      dividers.get(parent)?.dispose()
      dividers.delete(parent)
      publishDividers()
      parent.remove()
    }
    source.dispose()
  }

  /**
   * 重排、合并或拆分，保留成员身份。
   * @param source - 原分组
   * @param entry - 被拖动的成员
   * @param target - 指针命中的分组
   * @param place - 新组方向或移除被拖项后的插入位置
   * @example
   * move(left, notes, right, 0) // 笔记排在右组首位
   */
  function move(source: Group, entry: FlowMember, target: Group, place: Edge | number) {
    if (typeof place === 'string') {
      const added = group()
      const edge = place
      const division = runWithOwner(
        owner,
        // 让分隔组件继承区域的上下文，任意一侧移空时独立卸载。
        () =>
          createRoot(
            // 把释放函数保存在对应分割上，合并时只清理这一处。
            dispose => ({
              ...split(target.element, edge, added.element, { feedback, renderDivider }),
              dispose,
            }),
          ),
      )
      dividers.set(division.branch, division)
      publishDividers()
      target = added
      place = 0
    }
    if (source !== target) remove(source, entry)
    target.items.set(insertAt(removeItem(val(target.items), entry), place, entry))
  }

  const { draggable, receive } = areaDrag(groups, move)
  return {
    /**
     * 登记一个独立内容单元。
     * @param host - 已挂载的内容节点
     * @param id - 外层分配的区域内唯一标识
     * @param memberOwner - 内容插件创建时的作用域
     * @returns 撤销该成员登记的函数
     * @example
     * const release = layout.add(host, 'report', getOwner()) // 外层按 report 识别这一项
     */
    add(host: HTMLElement, id: string, memberOwner: ReturnType<typeof getOwner>) {
      const entry = runWithOwner(
        memberOwner,
        // 在内容插件的作用域创建拖放状态，跨组后继续使用。
        () => {
          const {
            plugin: drag_,
            controller: { dragging },
          } = configPlugin(draggable, { payload: id, moveSource: false, activationDistance: 4 })
          return {
            id,
            handle: configPlugin(flowHandle, { id, feedback, drag: drag_, dragging, drop: receive(true) }).plugin,
            slot: configPlugin(flowSlot, { host, drop: receive(false) }).plugin,
          }
        },
      )
      const target: Group = groups.values().next().value ?? group()
      if (!target.element.parentNode) root.append(target.element)
      target.items.set([...val(target.items), entry])
      return () => {
        const current = find(groups, group => val(group.items).includes(entry))?.value
        if (current) remove(current, entry)
      }
    },
    /** 释放布局与所有分区的作用域。 */
    dispose() {
      for (const current of groups.values()) current.dispose()
      groups.clear()
      for (const divider of dividers.values()) divider.dispose()
      dividers.clear()
      views.dividers.set([])
      publishGroups()
      root.remove()
    },
  }
}

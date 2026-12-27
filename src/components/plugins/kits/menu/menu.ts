/**
 * 让多个入口共用一份命令菜单的插件。
 *
 * 在当前层定位菜单项，将可用命令的标识交给调用方。
 *
 * 按钮和菜单共用浮层，鼠标和键盘共用导航位置。
 */
import { IdGenerator, type ID } from '@edsolater/fnkit'
import { createDomRef } from '@/capabilities/createDomRef'
import { createEffect, createState, state, untrack, val, type Source } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { configPlugin } from '../../tools/configPlugin'
import { createInactivePlugin, type PluginCore, type PluginResult } from '../../tools/createInactivePlugin'
import { createInactivePlugins } from '../../tools/createInactivePlugins'
import { keyboard } from '../keyboard/keyboard'
import { navigation } from '../navigation/navigation'
import { popover, type PopoverController } from '../Popover/popover'
import './menu.style'

/** 每层独立配置菜单顺序、可用性和动作。 */
export interface MenuOptions<T extends ID> {
  /** 同层标识唯一，只有已接入的项参与导航。 */
  items: Source<T[]>

  /**
   * 判断该项是否禁用。禁用项仍可定位，省略时全部可用。
   * @param id - 本层菜单项的标识
   * @returns 布尔值或它的来源。值为 true 时禁止执行和展开。
   */
  isDisabled?: (id: T) => Source<boolean>

  /**
   * 激活可用叶项时执行一次，随后收起整条菜单。
   * @param id - 要执行的命令标识
   */
  onSelect: (id: T) => void
}

/** 当前层的打开状态、活动项和成员入口。 */
export interface MenuController<T extends ID> {
  /** 打开或关闭当前层，保留原有焦点交接。 */
  open: PopoverController['showPopover']
  close: PopoverController['hidePopover']
  /**
   * 在已打开的菜单中激活指定项，分支展开子菜单，叶项执行选择。
   * @param id - 本层菜单项的标识。未挂载或禁用的项不改变当前位置
   */
  select(id: T): void

  /** 正文是否已打开。 */
  isOpen: Source<boolean>

  /** 当前项的标识，空层为 undefined。 */
  current: Source<T | undefined>

  /**
   * 把已有节点接入本层，作为可执行的叶项。
   * @param id - 对应 items 中的一项
   * @returns 直接交给该项 use 的插件
   */
  item(id: T): PluginResult<object>

  /**
   * 为本层的一项配置子菜单。该项只接子层的 trigger，展开时保留父层位置。
   * @param options - 父项标识 id 与子层自己的顺序、禁用条件和选择回调
   * @returns 子菜单的触发项、正文插件和控制器
   * @example
   * const selected = createState('')
   * const actions_ = configPlugin(menu<string>, { items: ['分享'], onSelect: selected.set })
   * const share_ = configPlugin(actions_.controller.submenu<string>, {
   *   id: '分享', items: ['复制链接'], onSelect: selected.set,
   * })
   * const view = <>
   *   <Button use={actions_.plugins.trigger}>更多</Button>
   *   <Card use={actions_.plugins.body}><Text use={share_.plugins.trigger}>分享</Text></Card>
   *   <Card use={share_.plugins.body}><Text use={share_.controller.item('复制链接')}>复制链接</Text></Card>
   *   <Text>{selected}</Text>
   * </>
   * // 挂载后点击“更多”，按 → 再按 Enter，收起两层并显示“复制链接”。
   */
  submenu<U extends ID>(options: MenuOptions<U> & { id: T }): MenuResult<U>
}

/** 根层和子层都从触发端进入，各自有独立的正文和当前位置。 */
interface MenuResult<T extends ID> {
  plugins: { trigger: PluginResult<object>; body: PluginResult<object> }
  controller: MenuController<T>
}

/** 一项可以执行本层命令，也可以展开子层。 */
interface MenuItem {
  element: HTMLElement
  child?: MenuBranch
}

/** 分支只在子层正文已挂载时展开，避免离开后才接管焦点。 */
interface MenuBranch {
  body: Partial<HTMLElement>
  panel: PopoverController
}

/** 子层在父层登记触发项，完成动作时直接关闭根层。 */
interface ParentMenu {
  root: PopoverController
  /**
   * 给子层配上父项身份。
   * @param child - 该项需要展开的浮层
   * @returns 父层成员插件和供子层引用的标签 ID
   */
  item(child: MenuBranch): PluginResult<{ id: string }>
}

/** 不同菜单允许使用相同业务标识，活动引用需在整份文档中唯一。 */
const itemIds = new IdGenerator('uikit-menu')

/**
 * 让一个或多个按钮打开同一份菜单。焦点留在正文，按 ↑ 或 ↓ 移动，按 Enter 或点击执行命令。
 * @param options - 有序菜单项、禁用条件和选择回调
 * @returns 触发按钮和菜单正文的插件，以及本层控制器
 * @example
 * const selected = createState('')
 * const { plugins: menu_, controller } = configPlugin(menu<string>, {
 *   items: ['复制'], onSelect: selected.set,
 * })
 * const view = <>
 *   <Button use={menu_.trigger}>更多</Button>
 *   <Card use={menu_.body}><Text use={controller.item('复制')}>复制</Text></Card>
 *   <Text>{selected}</Text>
 * </>
 * // 挂载后点击“更多”，按 Enter 收起菜单，按钮旁显示“复制”。
 */
export function menu<T extends ID>(options: MenuOptions<T>): MenuResult<T> {
  return createMenuLevel(options)
}

/**
 * 为一层菜单配置入口、正文和成员。子层用父项定位，根层允许多个按钮共用正文。
 * @param options - 本层的顺序、禁用条件和选择回调
 * @param parent - 子层所属的父项及整条菜单的关闭入口，根层省略
 * @returns 供这一层的宿主接入的插件和控制器
 * @example
 * const level_ = createMenuLevel({ items: ['复制'], onSelect: selected.set })
 * const view = <Text use={level_.controller.item('复制')}>复制</Text>
 * // 将该项挂到本层正文中，打开菜单后按 Enter 选中“复制”。
 */
function createMenuLevel<T extends ID>(options: MenuOptions<T>, parent?: ParentMenu): MenuResult<T> {
  /** 同层成员按标识查节点，指针从节点反查本层标识。 */
  const members = new Map<T, MenuItem>()
  const ids = new WeakMap<Element, T>()
  const mounted = createState(members, { equals: false, ownedWrite: true })
  const items = state(
    // 挂载先后不能改变业务指定的导航顺序。
    () => {
      const nodes = val(mounted)
      return val(options.items).filter(id => nodes.has(id))
    },
  )
  const { controller: position } = configPlugin(navigation<T>, { items, loop: true, stack: false })
  /** 菜单标识只含原始值，Navigation 的 Val<T> 与 T 相同。 */
  const current = position.current as Source<T | undefined>

  /** 菜单正文持有焦点，活动项只负责显示当前位置。 */
  const [body, receiveBody] = createDomRef()
  const { plugins: popover_, controller: panel } = configPlugin(popover, {
    trigger: { hasPopup: 'menu', triggerAction: parent ? false : 'toggle' },
    body: {
      autoFocus: body,
      $anchorPosition: parent ? 'right' : 'bottom',
      // 常规激活从头开始，空层不打开。
      onBeforeOpen({ event }) {
        if (val(current) === undefined) event.preventDefault()
        else position.first()
      },
    },
  })
  const root = parent?.root ?? panel
  const parentItem_ = parent?.item({ body, panel })

  // 移除当前项后让首项成为新目标，旧项重新插入也不夺回位置。
  createEffect(items, () => {
    const id = val(current)
    if (id !== undefined) position.goTo(id)
  })

  const active = state(
    // 按标识找回重排后仍在本层的活动项。
    () => {
      const id = val(current)
      return id === undefined ? undefined : val(mounted).get(id)
    },
  )
  // 只在离开分支时检查子层是否仍然打开，展开动作本身不触发清理。
  createEffect(active, item => {
    const child = item?.child?.panel
    if (child) return () => { if (untrack(child.isOpen.accessor)) child.hidePopover() }
  })
  // 重排后即使当前节点不变，也要重新确认它在可见区域内。
  createEffect([panel.isOpen, active, items], ([open, item]) => {
    if (!open) return
    if (item) item.element.scrollIntoView({ block: 'nearest' })
    else panel.hidePopover()
  })

  const member = createInactivePlugin<{ id: T; child?: MenuBranch }, { id: string }>({
    name: 'menu-item',
    // 声明本层身份，实际节点进出时再更新可导航列表。
    pluginCore({ pluginOptions: { id, child }, addProps }) {
      const domId = `uikit-menu-${itemIds.genID()}`
      /** 当前菜单项的可用性，同时供辅助技术和外观使用。 */
      const disabled = state(() => menuFlag(val(options.isDisabled?.(id), false)))
      /** 当前项由键盘导航或指针移动确定。 */
      const selected = state(() => menuFlag(val(current) === id))
      addProps({
        id: domId,
        style: declareTokenStyles({
          'menu-current': selected.token,
          'menu-disabled': disabled.token,
        }),
        htmlProps: {
          'role': 'menuitem',
          'aria-disabled': disabled.attribute,
          'data-active': selected.attribute,
        },
        // 宿主撤回后不再接受指针或键盘操作。
        domRef(element) {
          members.set(id, { element, child })
          ids.set(element, id)
          mounted.set(members)
          return () => {
            ids.delete(element)
            // 分支和叶项原位互换时，旧宿主撤回前，新宿主可能已接管同一标识。
            if (members.get(id)?.element !== element) return
            members.delete(id)
            mounted.set(members)
          }
        },
      })
      return { id: domId }
    },
  })

  /**
   * 展开分支，或执行可用命令后收起整条菜单。空层和禁用项留在原处。
   * @param id - 按键或点击指向的菜单项
   * @param element - 持有焦点的本层正文，子层返回时重新聚焦
   * @param branchOnly - 右方向键只打开分支，其他激活方式也可执行叶项
   * @example
   * activate('分享', element, true) // 已挂载的“分享”子层打开，保留父层
   */
  function activate(id: T | undefined, element: HTMLElement, branchOnly = false) {
    if (id === undefined || val(options.isDisabled?.(id))) return
    const item = members.get(id)!
    if (item.child) {
      if (item.child.body.isConnected)
        item.child.panel.showPopover({ source: item.element, restoreFocus: element })
    } else if (!branchOnly) {
      options.onSelect(id)
      root.hidePopover()
    }
  }

  /**
   * 从项内文字或图标找到本层成员并设为当前项。空白处和其他层的事件不移动位置。
   * @param target - 指针实际指向的元素
   * @returns 导航确认的当前标识，未命中可导航项时为 undefined
   */
  function pointTo(target: EventTarget | null) {
    const item = (target as Element).closest('[role=menuitem],[role=menu]')
    const id = item ? ids.get(item) : undefined
    if (id === undefined || id === val(current)) return id
    position.goTo(id)
    return val(current) === id ? id : undefined
  }

  const controller: MenuController<T> = {
    open: panel.showPopover,
    close: panel.hidePopover,
    // 确认可激活后再移动高亮，避免禁用项抢走当前位置。
    select(id) {
      if (!body.matches?.(':popover-open') || !members.has(id) || val(options.isDisabled?.(id))) return
      position.goTo(id)
      activate(id, body as HTMLElement)
    },
    isOpen: panel.isOpen,
    current,
    item: id => configPlugin(member, { id }),
    // 子层的 trigger 自带父项身份，调用者只接入一次。
    submenu: branch => createMenuLevel(branch, {
      root,
      item: child => configPlugin(member, { id: branch.id, child }),
    }),
  }

  // 根按钮沿用原生激活。分支由父层处理点击和按键。
  const triggerCore: PluginCore<object, object> = ({ addProps }) => {
    const opener_ = parentItem_ ?? configPlugin(keyboard, {
      shortcuts: {
        // 按 ↑ 打开后停在末项，其余入口沿用首项。
        'down, up': ({ element, event }) => {
          if (!body.isConnected) return
          const opening = panel.showPopover({ source: element })
          if (event.key === 'ArrowUp') opening.result.then(open => { if (open) position.last() })
        },
        'enter': ({ event }) => event.repeat ? undefined : false,
      },
    })
    addProps({ use: [popover_.trigger, opener_] })
    return {}
  }

  // 所有项共用正文上的键盘和指针入口。
  const bodyCore: PluginCore<object, object> = ({ addProps, addController }) => {
    addController({ select: controller.select, close: controller.close })
    const commands_ = configPlugin(keyboard, {
      shortcuts: {
        'up': position.previous,
        'down': position.next,
        'home': position.first,
        'end': position.last,
        'enter, space, right': ({ event, element }) => {
          if (!event.repeat) activate(val(current), element, event.key === 'ArrowRight')
        },
        'escape': () => { panel.hidePopover() },
        'left': () => { if (parent) panel.hidePopover() },
        // 保留浏览器的顺序导航，让 Popover 收起整条菜单。
        'tab, shift+tab': () => {
          root.hidePopover({ restoreFocus: false })
          return false
        },
      },
    })
    addProps({
      use: [popover_.body, commands_],
      domRef: receiveBody,
      htmlProps: {
        'role': 'menu',
        'aria-label': parentItem_ ? undefined : '操作菜单',
        'aria-labelledby': parentItem_?.controller.id,
        'tabIndex': -1,
        'aria-activedescendant': state(() => val(active)?.element.id),
      },
      on: {
        pointermove: ({ event }) => { pointTo(event.target) },
        click: ({ event, element }) => activate(pointTo(event.target), element),
      },
    })
    return {}
  }
  const roles = createInactivePlugins({
    trigger: { name: 'menu-trigger', pluginCore: triggerCore },
    body: { name: 'menu-body', pluginCore: bodyCore },
  }, { controller: () => controller })
  return configPlugin(roles)
}

/**
 * 将菜单项的状态同时交给样式和 HTML 属性。
 * @param matches - 当前项是否符合指定状态，例如已禁用或已选中
 * @returns 样式用 0 或 1，HTML 属性用字符串 'false' 或 'true'，避免布尔值 false 移除属性
 */
function menuFlag(matches: boolean) {
  return matches ? { token: 1, attribute: 'true' } as const : { token: 0, attribute: 'false' } as const
}

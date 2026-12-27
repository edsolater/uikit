/**
 * Popover 的成对节点能力。
 *
 * 负责连接触发节点与原生浮层，声明定位、显隐操作和状态；不提供正文或材料。
 * 使用方在实际按钮和内容节点上分别安装两个角色。
 */
import { fixed } from '../position/position'
import { declareTokenStyles } from '@/style-system'
import {
  getOrInsert,
  IdGenerator,
  sleep,
  task,
  type Task,
  type TaskPlugin,
} from '@edsolater/fnkit'
import {
  createEffect,
  createState,
  getOwner,
  onCleanup,
  type Source,
  type State,
  withDefault,
} from '@/foundation'
import { configPlugin } from '../../tools/configPlugin'
import { createInactivePlugins } from '../../tools/createInactivePlugins'
import { createDomProxy, type DomProxy } from '../../tools/domProxy'
import { taskDOMReady } from '../../tools/taskDOMReady'
import type {
  PluginCoreContext,
  PluginResult,
} from '../../tools/createInactivePlugin'
import './popover.style'
import { restoreFocus } from './focusRestoration'
import {
  createPopoverTransitions,
  type PopoverTransitionListener,
} from './popover-transition'

export type AnchorPosition = 'top' | 'right' | 'bottom' | 'left'
export type AnchorGap = 'sm' | 'md' | 'lg'
export type PopoverToggleEvent = Event & {
  readonly source: Element | null
  oldState: 'open' | 'closed'
  newState: 'open' | 'closed'
}

export interface PopoverEventContext {
  event: PopoverToggleEvent
}

export interface PopoverToggleContext extends PopoverEventContext {
  open: boolean
}

/** Popover 共用的开关动效设置；时长单位为毫秒。 */
export interface PopoverAnimation {
  $duration?: number
  $easing?: string
}

export interface PopoverTriggerOptions {
  /** 原生按钮动作，默认 toggle。false 关闭原生按钮关联。 */
  triggerAction?: 'toggle' | 'show' | 'hide' | false
  /** 触发端声明的弹出内容类型。按钮默认 dialog，关闭原生动作时默认不声明。 */
  hasPopup?: 'dialog' | 'menu'
}

export interface PopoverBodyOptions {
  /** 主体相对锚点的方向，默认 top。 */
  $anchorPosition?: Source<AnchorPosition | undefined>
  /** 指定锚点与主体的间距档位，默认 md；实际距离由样式定义。 */
  $anchorGap?: Source<AnchorGap | undefined>
  popover?: 'auto' | 'hint' | 'manual'
  /** 首个完成的值决定是否默认打开一次；后续变化不重新初始化。 */
  defaultOpen?: Source<boolean | undefined>
  /** 打开时优先聚焦的 DOM 引用；省略时使用正文首个可聚焦节点，false 不注入自动聚焦。Controller 和组件目标尚未支持。 */
  autoFocus?: Partial<HTMLElement> | false

  /** 默认用 160 毫秒和 ease 淡入、淡出；时长为零时即时显隐。 */
  $animation?: PopoverAnimation

  /**
   * 打开浮层前触发。
   * @param context - 本次切换的上下文
   */
  onBeforeOpen?: (context: PopoverEventContext) => void
  /**
   * 关闭浮层前触发。
   * @param context - 本次切换的上下文
   */
  onBeforeClose?: (context: PopoverEventContext) => void
  /**
   * 切换浮层后触发。
   * @param context - 本次切换的上下文
   */
  onToggle?: (context: PopoverToggleContext) => void
  /**
   * 切换浮层前触发。
   * @param context - 本次切换的上下文
   */
  onBeforeToggle?: (context: PopoverToggleContext) => void
  /** 正文打开过渡进入活动阶段。 */
  onOpenStart?: PopoverTransitionListener
  /** 正文打开过渡全部完成。 */
  onOpenEnd?: PopoverTransitionListener
  /** 正文关闭过渡进入活动阶段。 */
  onCloseStart?: PopoverTransitionListener
  /** 正文关闭过渡全部完成。 */
  onCloseEnd?: PopoverTransitionListener
  /** 已经开始的打开或关闭过渡被取消。 */
  onCancel?: PopoverTransitionListener
  // TODO：onProgress 尚未实现；需按需读取真实过渡进度，参数与进度汇总方式仍待确定。
  /**
   * 预留浮层翻面通知，目前不会触发。
   * 浏览器已有 anchored fallback 条件查询，但没有直接的原生翻面通知事件。
   * 该 CSS 条件只能作用于容器后代和伪元素，不能依据自身查询修改容器自身。
   * 未来是否提供原生通知、何时提供尚不确定。
   * @param event - 预留的翻面事件
   * @see https://developer.chrome.com/blog/anchored-container-queries
   */
  onPopoverFlip?: (event: PopoverToggleEvent) => void
}

/** 主动打开时，从已登记的节点中指定本次入口。 */
interface PopoverShowOptions {
  /** 本次定位与原生浮层归属的依据。节点未登记到本组或已断开时，打开结果为 false。 */
  source: HTMLElement
  /** 主动关闭时的恢复目标。默认取来源，autoFocus 为 false 时无默认目标。子浮层可指定持有焦点的父正文。 */
  restoreFocus?: HTMLElement
}

/** 触发端的显隐操作与本组打开状态。 */
export interface PopoverTriggerController {
  /**
   * 与正文端共享的原生打开状态。
   */
  isOpen: State<boolean>
  /**
   * 显示本组浮层。不传选项时，新打开默认取首个登记入口，已打开则保留原入口。
   * 显式指定的 source 未登记到本组或已断开时，操作结果为 false。
   * 新打开时可用 restoreFocus 指定恢复目标。autoFocus 为 false 时不默认补回来源。
   * 同步返回本次 TaskResult；await execution.result 等待原生操作执行，execution.cancel() 可取消尚未执行的操作。
   */
  showPopover: Task<boolean, [options?: PopoverShowOptions]>
  /**
   * 关闭本组浮层。Tab 离开时传 restoreFocus: false，让浏览器先完成焦点移动。
   */
  hidePopover: Task<boolean, [options?: { restoreFocus?: false }]>
  /**
   * 切换浮层；force 可指定打开或关闭。
   */
  togglePopover: Task<boolean, [options?: { force?: boolean }]>
}

/**
 * 正文端的显隐操作与本组打开状态。
 */
export interface PopoverBodyController {
  /**
   * 与触发端共享的原生打开状态。
   */
  isOpen: State<boolean>
  /**
   * 与触发端共用打开操作。不传选项时，新打开默认取首个登记入口，已打开则保留原入口。
   */
  showPopover: PopoverTriggerController['showPopover']
  /**
   * 请求关闭本组正文。焦点没有新去向且恢复目标仍可用时，默认尝试聚焦该目标。
   */
  hidePopover: PopoverTriggerController['hidePopover']
  /**
   * 切换正文；force 可指定打开或关闭。
   */
  togglePopover: Task<boolean, [options?: { force?: boolean }]>
}

/**
 * 本组两端的控制入口，以及常用显隐操作的快捷引用。
 */
export interface PopoverController {
  /**
   * 触发端的完整控制入口。
   */
  trigger: PopoverTriggerController
  /**
   * 正文端的完整控制入口。
   */
  body: PopoverBodyController
  /**
   * 两端共享的同一个打开状态。
   */
  isOpen: State<boolean>
  /**
   * trigger.showPopover 的直接引用，不另外包装操作。
   */
  showPopover: PopoverTriggerController['showPopover']
  /**
   * body.hidePopover 的直接引用，不另外包装操作。
   */
  hidePopover: PopoverBodyController['hidePopover']
  /**
   * trigger.togglePopover 的直接引用，force 可指定打开或关闭。
   */
  togglePopover: PopoverTriggerController['togglePopover']
}

/** 两端的构建配置；字段继续对应各自负责的节点。 */
export interface PopoverOptions {
  /**
   * 触发节点的原生动作配置。
   */
  trigger?: PopoverTriggerOptions
  /**
   * 正文节点的定位、打开与事件配置。
   */
  body?: PopoverBodyOptions
}

/** 两端的能力结果集合；各端可直接交给实际节点的 use。 */
export type PopoverPlugins = {
  /**
   * 安装到触发节点的能力声明。
   */
  trigger: PluginResult<PopoverTriggerController>
  /**
   * 安装到正文节点的能力声明。
   */
  body: PluginResult<PopoverBodyController>
}

/** 成对能力及其控制入口；集合本身不作为单个 Plugin 交给 use。 */
export interface PopoverResult {
  /**
   * 两端的能力结果，分别安装到实际节点。
   */
  plugins: PopoverPlugins
  /**
   * 两端的完整 Controller 与常用操作快捷引用。
   */
  controller: PopoverController
}

const popoverIdGenerator = new IdGenerator('uikit-popover')
const popoverGroups = new WeakMap<
  object,
  ReturnType<typeof createPopoverGroup>
>()

/** 一次实际打开对应一份来源记录。切换入口后，旧关闭请求不能再操作新浮层。 */
interface PopoverOpening {
  source: HTMLElement | undefined
  restoreTarget: HTMLElement | undefined
  /** 程序切换入口时，浏览器记住的可能是上一枚按钮。 */
  previousFocus: Element | null
}

/**
 * 两端共享同一套关联，正文替换、单个入口撤回和整个作用域退出都在这里解绑。
 * @returns 本次配置的节点登记、打开状态和控制目标
 * @example
 * const group = createPopoverGroup()
 * group.triggers.size // 0，尚未挂载任何入口
 */
function createPopoverGroup() {
  const triggers = new Set<HTMLElement>()
  const group = {
    id: `uikit-popover-${popoverIdGenerator.genID()}`,
    isOpen: createState(false),
    active: true,
    triggers,
    triggerAction: 'toggle' as NonNullable<PopoverTriggerOptions['triggerAction']>,
    hasPopup: undefined as PopoverTriggerOptions['hasPopup'],
    opening: undefined as PopoverOpening | undefined,
    bodyElement: undefined as HTMLElement | undefined,
    firstBody: Promise.withResolvers<void>(),
    bodyTarget: undefined as DomProxy<HTMLElement> | undefined,
    syncTrigger,
    setBody,
  }

  /**
   * 只给本次打开的入口标记展开。撤回时同时解除原生目标与无障碍引用。
   * @param trigger - 正在关联或撤回的触发节点
   * @param body - 当前正文，撤回时为空
   * @param open - 默认读取正文的原生开关状态。原生关闭即将生效时传 false，提前恢复所有按钮的关联
   * @example
   * syncTrigger(trigger, body) // 按钮和本次正文配对
   */
  function syncTrigger(trigger: HTMLElement, body?: HTMLElement, open = body?.matches(':popover-open')) {
    const expanded = open && group.opening?.source === trigger
    // 浏览器会把所有原生关联按钮都读成已展开。打开期间只保留实际按钮的原生关联。
    if (group.triggerAction && trigger instanceof HTMLButtonElement)
      trigger.popoverTargetElement = body && (!open || expanded) ? body : null
    if (body) trigger.setAttribute('aria-controls', body.id)
    else trigger.removeAttribute('aria-controls')
    trigger.ariaExpanded = triggers.has(trigger) ? String(Boolean(expanded)) : null
  }

  /**
   * 撤回仍打开的正文时尝试恢复焦点，再让所有入口同时改用新正文或解除关联。
   * @param body - 接入的新正文，省略时撤回当前正文
   * @example
   * setBody(body) // 所有已挂载按钮改为指向当前正文
   */
  function setBody(body?: HTMLElement) {
    const previous = group.bodyElement
    // 撤回只交接旧正文仍持有的焦点，关闭事件由浏览器负责。
    if (previous?.matches(':popover-open') && previous.contains(previous.ownerDocument.activeElement))
      restoreFocus(previous, group.opening?.restoreTarget)
    if (previous?.id === group.id) previous.removeAttribute('id')
    if (body && !body.id && group.hasPopup) body.id = group.id
    group.bodyElement = body
    group.opening = undefined
    if (!body) group.bodyTarget = undefined
    group.firstBody.resolve()
    for (const trigger of triggers) syncTrigger(trigger, body)
    group.isOpen.set(false)
  }

  // 组合可先于宿主退出，等待首次交付的命令也必须结束。
  onCleanup(() => {
    group.active = false
    setBody()
    triggers.clear()
  })
  return group
}

type PopoverGroup = ReturnType<typeof createPopoverGroup>

/**
 * 以本次实际触发节点作为原生来源，让浏览器接管 CSS 锚定与父子浮层的归属。
 * @param group - 本组触发端和打开记录
 * @param body - 已挂载的正文
 * @param options - 本次来源及可选的恢复目标。省略时新打开默认取首个登记入口，已打开则保留原入口
 * @returns 正文是否已打开。显式来源未登记到本组或已断开时返回 false
 * @example
 * showPopover(group, body, { source: item, restoreFocus: parent }) // 子层定位到菜单项，退出时返回父正文
 */
function showPopover(group: PopoverGroup, body: HTMLElement, options?: PopoverShowOptions) {
  const source = options?.source ?? group.triggers.values().next().value
  if (options && (!group.triggers.has(options.source) || !options.source.isConnected)) return false
  if (body.matches(':popover-open')) {
    if (!options || group.opening?.source === source) return true
    body.hidePopover()
  }
  body.showPopover({ source })
  const open = body.matches(':popover-open')
  if (!open) group.opening = undefined
  else if (options?.restoreFocus && group.opening)
    group.opening.restoreTarget = options.restoreFocus
  return open
}

/**
 * 关闭本组后只补回这次打开的焦点。原生关闭会一并收起后代，子层不逐级恢复。
 * @param group - 本组仍可用的触发端和恢复目标
 * @param body - 本次要关闭的正文
 * @param shouldRestore - 是否补充原生焦点恢复
 * @returns 正文是否已关闭
 * @example
 * hidePopover(group, body) // 关闭根层，若没有新焦点去向则回到本次按钮
 */
function hidePopover(group: PopoverGroup, body: HTMLElement, shouldRestore = true) {
  const opening = group.opening
  const focusBeforeClose = body.ownerDocument.activeElement
  const wasOpen = body.matches(':popover-open')
  if (wasOpen) body.hidePopover()
  const open = body.matches(':popover-open')
  group.isOpen.set(open)
  if (wasOpen && !open && shouldRestore && opening === group.opening) {
    // 关闭前已主动转移的焦点，即使恰好是打开前的节点也要保留。
    const nativeReturn = focusBeforeClose === opening?.previousFocus ? null : opening?.previousFocus
    restoreFocus(body, opening?.restoreTarget, nativeReturn)
  }
  return !open
}

/**
 * 打开等待正文挂载。关闭与切换只等首次交付，每次都使用请求时的正文与打开记录。
 * @param group - 触发器和正文共享的状态
 * @returns 控制浮层显隐的操作
 * @example
 * createPopoverActions(group) // 可请求打开或关闭本组浮层
 */
function createPopoverActions(group: PopoverGroup) {
  const withBody: TaskPlugin<{ body: HTMLElement }, false> = {
    // 任务准备期间发生重新打开或替换时，旧命令不再有效。
    async exec() {
      const opening = group.opening
      if (!group.bodyElement) await group.firstBody.promise
      const body = group.bodyElement
      return () => body && body === group.bodyElement && opening === group.opening
        ? { members: { body } }
        : { skip: false }
    },
  }

  return {
    isOpen: group.isOpen,
    /** 从指定入口打开。省略选项时保留原入口，尚未打开则默认取首个登记入口。 */
    showPopover: task(
      ({ el }, options?: PopoverShowOptions) =>
        el === group.bodyElement && showPopover(group, el, options),
      { plugin: [taskDOMReady(() => group.bodyTarget)] },
    ),
    /** 关闭本组浮层，Tab 离开时让浏览器先完成默认导航。 */
    hidePopover: task(
      // Tab 的默认行为发生在本轮按键回调及微任务之后。
      async ({ body, onCancel }, options?: { restoreFocus?: false }) => {
        if (options?.restoreFocus !== false) return hidePopover(group, body)
        const opening = group.opening
        let canceled = false
        onCancel(() => { canceled = true })
        await sleep()
        if (canceled || body !== group.bodyElement || opening !== group.opening) return false
        return hidePopover(group, body, false)
      },
      { plugin: [withBody] },
    ),
    /** 按 force 指定的状态开关浮层，省略时切换。 */
    togglePopover: task(
      // 切换和显式命令共用同一套来源选择与关闭恢复。
      ({ body }, options?: { force?: boolean }) =>
        (options?.force ?? !body.matches(':popover-open'))
          ? showPopover(group, body)
          : hidePopover(group, body),
      { plugin: [withBody] },
    ),
  }
}

/**
 * 有弹出语义的入口登记到本组并同步展开状态。关闭原生动作且未指定 hasPopup 时，只设置定位锚点。
 * @param arg1 - 触发选项、组合身份和声明入口
 * @returns 触发器控制接口
 * @example
 * popoverTriggerCore(context) // 允许多个按钮接入本组正文
 */
function popoverTriggerCore({
  pluginOptions: options,
  addController,
  addProps,
  id,
}: PluginCoreContext<PopoverTriggerOptions>): PopoverTriggerController {
  const group = getOrInsert(popoverGroups, id!, createPopoverGroup)
  group.triggerAction = options.triggerAction ?? 'toggle'
  group.hasPopup = options.hasPopup ?? (group.triggerAction ? 'dialog' : undefined)
  if (!group.hasPopup) {
    // Tooltip 和输入候选只需要一个具名锚点，保留宿主自己的语义和焦点。
    addProps({ style: { 'anchor-name': `--${group.id}` } })
    return createPopoverActions(group)
  }
  addProps({
    // 声明撤回只释放当前入口，不影响其余入口。
    domRef: trigger => {
      if (!group.active) return
      group.triggers.add(trigger)
      group.syncTrigger(trigger, group.bodyElement)
      return () => {
        group.triggers.delete(trigger)
        // 撤回恢复目标不改写本次打开者。父项移除时子层仍应回到父正文。
        if (group.opening?.restoreTarget === trigger) group.opening.restoreTarget = undefined
        group.syncTrigger(trigger)
      }
    },
    htmlProps: {
      'popovertargetaction': group.triggerAction || undefined,
      'aria-haspopup': group.hasPopup,
    },
  })
  if (group.triggerAction) addProps({
    on: {
      // 手动模式和键盘激活不会先触发外部关闭，须在默认动作前恢复按钮的原生目标。
      click: ({ event, element }) => {
        const body = group.bodyElement
        const source = group.opening?.source
        if (event.defaultPrevented || source === element || !body?.matches(':popover-open')) return
        if (group.triggerAction === 'hide' || !source) group.syncTrigger(element, body, false)
        else body.hidePopover()
      },
    },
  })
  const controller = createPopoverActions(group)
  if (group.triggerAction === 'show' || group.triggerAction === 'toggle') {
    addController({ showPopover: controller.showPopover })
  }
  if (group.triggerAction === 'toggle') addController({ togglePopover: controller.togglePopover })
  return controller
}

/**
 * 浮层节点声明原生 Popover、定位及状态事件。
 * 原生目标通过实际节点建立，不要求使用方传递共享 id。
 * @param arg1 - 浮层选项、节点代理和声明入口
 * @returns 正文控制接口
 * @example
 * popoverBodyCore(context) // 绑定原生浮层事件
 */
function popoverBodyCore({
  pluginOptions: options,
  addController,
  addProps,
  domProxy,
  id,
}: PluginCoreContext<PopoverBodyOptions>): PopoverBodyController {
  const group = getOrInsert(popoverGroups, id!, createPopoverGroup)
  group.bodyTarget = domProxy
  const transition = createPopoverTransitions(options)
  onCleanup(() => transition.dispose())
  /**
   * 恢复浮层原来的自动聚焦设置。
   */
  let restoreAutoFocus: (() => void) | undefined
  onCleanup(() => restoreAutoFocus?.())
  /** 当前定位方向同时决定定位区域和避让轴。 */
  const position = withDefault(options.$anchorPosition, 'top')
  const duration = options.$animation?.$duration
  addProps({
    // 正文引用交付后可立即关联已接入的按钮，两端允许以任意顺序挂载。
    domRef: body => {
      if (!group.active) return
      group.bodyTarget ??= createDomProxy<HTMLElement>(Promise.resolve(body), getOwner())
      group.setBody(body)
      return () => {
        if (group.bodyElement === body) group.setBody()
      }
    },
    use: configPlugin(fixed),
    style: {
      ...declareTokenStyles({
        'popover-gap': options.$anchorGap,
        'popover-placement': position,
        'uikit-popover-duration': duration === undefined ? undefined : `${duration}ms`,
        'uikit-popover-easing': options.$animation?.$easing,
      }),
      'position-anchor': group.hasPopup ? undefined : `--${group.id}`,
      'position-area': position,
    },
    htmlProps: {
      'popover': options.popover ?? 'auto',
      'data-placement': position,
      'data-anchor-gap': options.$anchorGap,
    },
    on: {
      beforetoggle: {
        passive: false,
        // 在开关前记录目标状态并准备焦点
        callback: ({ event, element }) => {
          const toggle = event as PopoverToggleEvent
          const open = toggle.newState === 'open'
          // 同一任务的 toggle 可能合并，此刻可由真实显隐确认上一请求。
          transition.confirmToggle(element)
          options.onBeforeToggle?.({ open, event: toggle })
          if (open) options.onBeforeOpen?.({ event: toggle })
          else {
            // 外部指针释放会在 click 之前关闭浮层，下一枚按钮要在原生激活前重新关联。
            for (const trigger of group.triggers) group.syncTrigger(trigger, element, false)
            options.onBeforeClose?.({ event: toggle })
          }
          if (!toggle.defaultPrevented) transition.requestToggle(open)
          if (open && !toggle.defaultPrevented) {
            const source = toggle.source instanceof HTMLElement ? toggle.source : undefined
            group.opening = {
              source,
              restoreTarget: options.autoFocus === false ? undefined : source,
              previousFocus: element.ownerDocument.activeElement,
            }
            restoreAutoFocus?.()
            restoreAutoFocus =
              options.autoFocus === false
                ? undefined
                : preparePopoverAutoFocus(element, options.autoFocus)
          }
        },
      },
      // 按浏览器实际状态同步浮层开关
      toggle: ({ event, element }) => {
        if (element !== group.bodyElement) return
        const open = element.matches(':popover-open')
        const toggle = event as PopoverToggleEvent
        if (!open) group.opening = undefined
        if (open) for (const trigger of group.triggers) group.syncTrigger(trigger, element)
        group.isOpen.set(open)
        transition.confirmToggle(element)
        options.onToggle?.({ open, event: toggle })
      },
    },
  })
  const controller = createPopoverActions(group)
  addController({ hidePopover: controller.hidePopover })
  // 首个完成的来源值只决定一次初始状态，不响应后续变化。
  let initialized = false
  // 只在初始化时应用默认展开状态
  createEffect(
    options.defaultOpen,
    open => {
      if (initialized) return
      initialized = true
      if (open) controller.showPopover()
    },
  )
  return controller
}

/**
 * 为当前能力作用域指定原生 autofocus，并返回原声明的恢复动作。
 * @param body - 浮层正文
 * @param requested - 希望聚焦的目标
 * @returns 恢复自动聚焦声明的函数，无目标时为 undefined
 * @example
 * preparePopoverAutoFocus(body, requested) // 退出时可恢复原声明
 */
function preparePopoverAutoFocus(
  body: HTMLElement,
  requested?: Partial<HTMLElement>,
): (() => void) | undefined {
  const target = requested
    ? resolveFocusTarget(body, requested)
    : findFirstFocusableElement(body)
  if (!target) return
  const marked = [
    ...(body.hasAttribute('autofocus') ? [body] : []),
    ...body.querySelectorAll<HTMLElement>('[autofocus]'),
  ].map(node => ({ node, value: node.getAttribute('autofocus')! }))
  marked.forEach(({ node }) => node.removeAttribute('autofocus'))
  target.setAttribute('autofocus', '')
  return () => {
    target.removeAttribute('autofocus')
    marked.forEach(({ node, value }) => node.setAttribute('autofocus', value))
  }
}

/**
 * 将正文内的 DOM 引用解析为实际元素；其他目标类型尚未支持。
 * TODO：后续在此扩充 Controller 与 Component 目标。
 * @param body - 限制焦点范围的正文
 * @param requested - 指定的聚焦目标
 * @returns 正文内的目标元素，引用无效或越界时抛 TypeError
 * @example
 * resolveFocusTarget(body, requested) // 只取正文内的目标
 */
function resolveFocusTarget(
  body: HTMLElement,
  requested: Partial<HTMLElement>,
): HTMLElement {
  if (typeof requested.isSameNode !== 'function')
    throw new TypeError('autoFocus 需要已接入的 DOM 引用')
  const target = [body, ...body.querySelectorAll<HTMLElement>('*')].find(node =>
    requested.isSameNode!(node),
  )
  if (!target) throw new TypeError('autoFocus 目标必须位于 Popover 正文中')
  return target
}

/**
 * 找到正文内按文档顺序出现的首个可聚焦节点。
 * @param body - 搜索的正文范围
 * @returns 第一个可聚焦的元素，找不到时无结果
 * @example
 * findFirstFocusableElement(body) // 按文档顺序查找
 */
function findFirstFocusableElement(body: HTMLElement): HTMLElement | undefined {
  const candidates = body.querySelectorAll<HTMLElement>(
    'button, input:not([type="hidden"]), select, textarea, a[href], area[href], summary, iframe, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), [tabindex]',
  )
  return [...candidates].find(
  // 排除禁用、隐藏或不可交互的聚焦目标
  candidate => {
    if (
      candidate.matches(':disabled') ||
      candidate.closest('[hidden], [inert]')
    )
      return false
    const visibility = getComputedStyle(candidate).visibility
    if (visibility === 'hidden' || visibility === 'collapse') return false
    for (
      let node: HTMLElement | null = candidate;
      node && node !== body;
      node = node.parentElement
    ) {
      if (getComputedStyle(node).display === 'none') return false
      const parent: HTMLElement | null = node.parentElement
      if (
        parent instanceof HTMLDetailsElement &&
        !parent.open &&
        parent.querySelector(':scope > summary') !== node
      )
        return false
    }
    return true
  })
}

/**
 * 在组件内构建成对浮层能力，配置分别作用于触发端和正文端。
 * 每次调用创建独立的一组，角色字段及 Controller 保持原协议。
 * 组合快捷操作直接引用角色的原 Task，不包装转发。
 * 详细行为见 [Popover](./SPEC.md)。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugins: popover_ } = configPlugin(popover)
 * const { trigger: { plugin: popoverTrigger_ }, body: { plugin: popoverBody_ } } = popover_
 * const view = <><Button use={popoverTrigger_}>打开</Button><Card use={popoverBody_}>说明</Card></> // 点击按钮显示说明
 */
export const popover: (options?: PopoverOptions) => PopoverResult =
  createInactivePlugins(
    {
      trigger: { name: 'popover-trigger', pluginCore: popoverTriggerCore },
      body: { name: 'popover-body', pluginCore: popoverBodyCore },
    },
    {
      /**
       * 为本组提供共享打开状态和常用显隐方法的直接引用。
       * @param arg1 - 触发器和正文控制器
       * @returns 整组浮层的控制接口
       */
      controller({ trigger, body }) {
        return {
          isOpen: trigger.isOpen,
          showPopover: trigger.showPopover,
          hidePopover: body.hidePopover,
          togglePopover: trigger.togglePopover,
        }
      },
    },
  )

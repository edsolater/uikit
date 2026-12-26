/**
 * Popover 的成对节点能力。
 *
 * 负责连接触发节点与原生浮层，声明定位、显隐操作和状态；不提供正文或材料。
 * 使用方在实际按钮和内容节点上分别安装两个角色。
 */
import { fixed } from '../position/position'
import {
  getOrInsert,
  IdGenerator,
  task,
  type Task,
  type TaskPlugin,
} from '@edsolater/fnkit'
import {
  createEffect,
  createState,
  onCleanup,
  toStateString,
  val,
  type Source,
  type State,
  withDefault,
} from '@/foundation'
import { configPlugin } from '../../tools/configPlugin'
import { createInactivePlugins } from '../../tools/createInactivePlugins'
import type { DomProxy } from '../../tools/domProxy'
import { taskDOMReady } from '../../tools/taskDOMReady'
import type {
  PluginCoreContext,
  PluginResult,
} from '../../tools/createInactivePlugin'
import './popover.style'
import {
  createPopoverTransitions,
  type PopoverTransitionListener,
} from './popover-transition'

export type AnchorPosition = 'top' | 'right' | 'bottom' | 'left'
export type AnchorGap = 'sm' | 'md' | 'lg'
export type PopoverToggleEvent = Event & {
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
  /** 原生按钮动作，默认 toggle；false 仅建立锚点，不接入按钮触发与展开语义。 */
  triggerAction?: 'toggle' | 'show' | 'hide' | false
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

/**
 * 触发端的显隐操作与本组打开状态。
 */
export interface PopoverTriggerController {
  /**
   * 与正文端共享的原生打开状态。
   */
  isOpen: State<boolean>
  /**
   * 显示本组浮层；操作配置尚待确定。
   * 同步返回本次 TaskResult；await execution.result 等待原生操作执行，execution.cancel() 可取消尚未执行的操作。
   */
  showPopover: Task<boolean>
  /**
   * 关闭本组浮层；焦点恢复遵循浏览器原生行为。
   */
  hidePopover: Task<boolean>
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
   * 请求显示本组正文，打开配置由正文端决定。
   */
  showPopover: Task<boolean>
  /**
   * 请求关闭本组正文，焦点恢复遵循浏览器原生行为。
   */
  hidePopover: Task<boolean>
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

/**
 * 为一次组合准备锚点名称和共享的打开状态。
 * @returns 同组角色共用的锚点和打开状态
 * @example
 * const group = createPopoverGroup() // 触发器和浮层共用同一组状态
 */
function createPopoverGroup() {
  const name = `uikit-popover-${popoverIdGenerator.genID()}`
  const group = {
    anchor: `--${name}`,
    isOpen: createState(false),
    active: true,
    triggerElement: undefined as HTMLButtonElement | undefined,
    bodyElement: undefined as HTMLElement | undefined,
    // 关闭和切换只等首次引用。正文未曾交付时，组合退出也必须结束等待。
    firstBody: Promise.withResolvers<HTMLElement | undefined>(),
    bodyTarget: undefined as DomProxy<HTMLElement> | undefined,
  }
  // 组合可能先于宿主退出。旧的异步关联曾在退出后把正文重新写回按钮。
  onCleanup(() => {
    group.active = false
    group.firstBody.resolve(undefined)
    if (group.triggerElement && group.bodyElement) group.triggerElement.popoverTargetElement = null
    group.triggerElement = undefined
    group.bodyElement = undefined
  })
  return group
}

/**
 * 打开等正文挂载，关闭与切换只等正文引用。Task 在执行原生操作前检查取消。
 * 组合退出后，尚未恢复的任务不再操作已释放的节点声明。
 * 原生 toggle 更新状态，关闭操作另读实际结果以覆盖节点移除不派事件的情况。
 * @param group - 触发器和正文共享的状态
 * @returns 控制浮层显隐的操作
 * @example
 * createPopoverActions(group) // 可请求打开或关闭本组浮层
 */
function createPopoverActions(group: ReturnType<typeof createPopoverGroup>) {
  const withBody: TaskPlugin<{ body: HTMLElement }, false> = {
    // 在准备阶段取得引用。曾在此等待浏览器空闲，导致选项已提交但浮层迟迟不关闭。
    async exec() {
      const body = await group.firstBody.promise
      return () => body && body === group.bodyElement ? { members: { body } } : { skip: false }
    },
  }

  return {
    isOpen: group.isOpen,
    /**
     * 请求显示本组浮层。
     */
    showPopover: task(
    // 作用域仍有效时显示浮层，检查是否已打开
    ({ el }) => {
      if (el !== group.bodyElement) return false
      el.showPopover()
      return el.matches(':popover-open')
    }, { plugin: [taskDOMReady(() => group.bodyTarget)] }),
    /**
     * 请求关闭本组浮层并读取实际关闭结果。
     */
    hidePopover: task(
    // 等节点就绪后关闭浮层，按实际显隐更新状态
    ({ body }) => {
      if (body.matches(':popover-open')) body.hidePopover()
      const open = body.matches(':popover-open')
      group.isOpen.set(open)
      return !open
    }, { plugin: [withBody] }),
    /**
     * 切换或指定打开状态。
     */
    togglePopover: task(
    // 按 force 指定的状态开关浮层，省略时切换
    ({ body }, options?: { force?: boolean }) => {
      const expectedOpen = options?.force ?? !body.matches(':popover-open')
      body.togglePopover(options?.force)
      return body.matches(':popover-open') === expectedOpen
    }, { plugin: [withBody] }),
  }
}

/**
 * 触发节点声明本组锚点，按配置接入原生按钮行为。
 * 内容及按钮身份由使用方提供。
 * @param arg1 - 触发选项、组合身份和声明入口
 * @returns 触发器控制接口
 * @example
 * popoverTriggerCore(context) // 将触发器关联到本组锚点
 */
function popoverTriggerCore({
  pluginOptions: options,
  addProps,
  id,
}: PluginCoreContext<PopoverTriggerOptions>): PopoverTriggerController {
  const group = getOrInsert(popoverGroups, id!, createPopoverGroup)
  addProps({ style: { 'anchor-name': group.anchor } })
  if (options.triggerAction !== false)
    addProps({
      // 触发端仅在原生关联声明存活期间拥有按钮。
      domRef: element => {
        if (!group.active) return
        const button = element as HTMLButtonElement
        group.triggerElement = button
        if (group.bodyElement) button.popoverTargetElement = group.bodyElement
        return () => {
          if (group.triggerElement !== button) return
          if (group.bodyElement) button.popoverTargetElement = null
          group.triggerElement = undefined
        }
      },
      htmlProps: {
        'popovertargetaction': options.triggerAction ?? 'toggle',
        'aria-expanded': toStateString(group.isOpen),
        'aria-haspopup': 'dialog',
      },
    })
  return createPopoverActions(group)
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
      group.bodyElement = body
      group.firstBody.resolve(body)
      if (group.triggerElement) group.triggerElement.popoverTargetElement = body
      return () => {
        if (group.bodyElement !== body) return
        const button = group.triggerElement
        if (button) button.popoverTargetElement = null
        group.bodyElement = undefined
      }
    },
    use: configPlugin(fixed),
    style: {
      '--uikit-popover-duration': duration === undefined ? undefined : `${duration}ms`,
      '--uikit-popover-easing': options.$animation?.$easing,
      'position-anchor': group.anchor,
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
          else options.onBeforeClose?.({ event: toggle })
          if (!toggle.defaultPrevented) transition.requestToggle(open)
          if (open && !toggle.defaultPrevented) {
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
        const open = element.matches(':popover-open')
        group.isOpen.set(open)
        const toggle = event as PopoverToggleEvent
        transition.confirmToggle(element)
        options.onToggle?.({ open, event: toggle })
      },
    },
  })
  const controller = createPopoverActions(group)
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

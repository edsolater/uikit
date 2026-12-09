/**
 * 实际宿主的补充提示插件。
 *
 * 复用 Popover 双端能力显示辅助信息，拥有跨宿主／正文的阅读交互。
 *
 * 使Label问号及其他宿主共用同一提示能力。
 */
import {
  AbortController,
  IdGenerator,
  isBoolean,
  task,
  type AbortSignal,
  type Task,
  type TaskContext,
  type TaskResult,
} from '@edsolater/fnkit'
import {
  createComponent,
  createEffect,
  check,
  children,
  onCleanup,
  untrack,
  state,
  val,
} from '@/foundation'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { createPivStructure } from '../../../Piv/plugin/structure'
import { Piv } from '../../../Piv/Piv'
import type { PivProps } from '../../../Piv/Piv'
import { toJSX } from '../../../tools/toJSX'
import {
  createPopoverPlugins,
  type PopoverBodyOptions,
  type PopoverController,
} from '../Popover/popover'
import './tooltip.style'

/** 字符串或组件模板及其Source；内容含义由调用方决定。 */
export type TooltipOptions = {
  content: PivProps['children']
  /** 提示相对宿主的方向，默认 top。 */
  $anchorPosition?: PopoverBodyOptions['$anchorPosition']
  /** 宿主与提示的间距档位，默认 md。 */
  $anchorGap?: PopoverBodyOptions['$anchorGap']
}
/** 仅公开打开状态与显示关闭操作，不冒充宿主的DOM身份。 */
export type TooltipController = {
  /** Popover 的原生打开状态。 */
  isOpen: PopoverController['isOpen']
  /**
   * 显示现有内容并取消延迟关闭；通过 execution.result 等待，通过 execution.cancel() 取消本次执行。
   */
  showPopover: Task<void>
  /**
   * 关闭提示并取消延迟关闭，不主动移动焦点；通过 execution.result 等待原生关闭操作执行。
   */
  hidePopover: Task<void>
}

const tooltipIdGenerator = new IdGenerator('uikit-tooltip')

/**
 * 返回提示是否有可读内容的 Source，保留数字0；空值和空字符串不产生提示。
 * @example
 * const hasContent = hasTooltipContent(props.tooltip)
 * <Show when={hasContent}>补充说明</Show>
 */
export function hasTooltipContent(source: TooltipOptions['content']) {
  return resolveTooltipContent(source).hasContent
}

/**
 * 将内容来源解析成实际渲染结果及是否非空的来源。
 * 子内容只解析一次，判空与浮层共用该结果，不另行构造模板。
 */
function resolveTooltipContent(source: TooltipOptions['content']) {
  const resolved = children(() => toJSX(source))
  const content = state(() => resolved())
  const hasContent = check(content, value => (Array.isArray(value) ? value : [value]).some(item =>
    item !== undefined && item !== null && !isBoolean(item) && item !== '',
  ))
  return { content, hasContent }
}

/** 转交同一次显隐的结果和动作报告，保留底层异常。 */
async function forwardPopoverAction(
  execution: TaskResult<void | boolean>,
  context: TaskContext,
  dismissed?: AbortSignal,
) {
  const cancellation = context.onCancel(reason => execution.cancel(reason))
  const close = dismissed?.onAbort(() => execution.cancel(dismissed.reason))
  try {
    await execution.result
    context.reportSuccess(await execution.isSuccess)
  } catch (error) {
    if (!dismissed?.aborted || error !== dismissed.reason) throw error
    context.reportSuccess(false)
  } finally {
    cancellation.unsubscribe()
    close?.unsubscribe()
  }
}

/**
 * 沿 Piv 实例挂载附属浮层，保留宿主原有 id 与声明优先级。
 * 附属结构与离开关闭计时归构建作用域，浮层内容仍由原 Source 持续更新。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: letTooltip } = tooltip({ content: '补充说明' })
 * <Text use={letTooltip}>正文</Text>
 */
export const tooltip = createInactivePlugin<TooltipOptions, TooltipController>({
  name: 'tooltip',
  pluginCore({
    pluginOptions: options,
    addProps,
    domProxy,
  }): TooltipController {
    const tooltipId = `uikit-tooltip-${tooltipIdGenerator.genID()}`
    const { content, hasContent } = resolveTooltipContent(state(() => options.content))
    const { plugins, controller } = createPopoverPlugins({
      trigger: { triggerAction: false },
      body: {
        popover: 'hint',
        autoFocus: false,
        /**
         * 将当前方向来源交给 Popover 定位。
         */
        get $anchorPosition() { return options.$anchorPosition },
        /**
         * 将当前间距来源交给 Popover 样式。
         */
        get $anchorGap() { return options.$anchorGap },
      },
    })
    let hovered = false
    let focused = false
    let opening: AbortController | undefined
    let closeTimer: ReturnType<typeof setTimeout> | undefined
    /**
     * 取消尚未执行的离开关闭动作。
     */
    const cancelClose = () => clearTimeout(closeTimer)
    /**
     * 当前仍有提示内容时显示，同时取消旧关闭动作。
     */
    const open = task(context => {
      cancelClose()
      if (!val(hasContent)) return context.reportSuccess(false)
      opening ??= new AbortController()
      return forwardPopoverAction(controller.showPopover(), context, opening.signal)
    })
    /**
     * 离开阅读区域后延迟关闭，保留跨越浮层间距的机会。
     */
    const leave = () => {
      cancelClose()
      hovered = false
      if (!focused) {
        closeTimer = setTimeout(dismiss, 150)
      }
    }
    /**
     * 进入任一阅读区域，显示并取消关闭。
     */
    const enter = () => {
      hovered = true
      open()
    }
    /**
     * 关闭并保留焦点，取消尚未执行的离开动作。
     */
    const dismiss = task(context => {
      cancelClose()
      opening?.abort()
      opening = undefined
      // 首次为空时正文尚未创建，不等待一个不存在的 DOM 配对。
      if (!untrack(() => val(hasContent) || val(controller.isOpen))) return context.reportSuccess(false)
      return forwardPopoverAction(controller.hidePopover(), context)
    })
    onCleanup(cancelClose)
    // 内容清空时读取原生关闭结果；移出 document 本身不一定派发 toggle。
    createEffect(
      hasContent,
      present => {
        if (!present) dismiss()
      },
    )
    // 首次非空才创建正文 DOM；清空只移出 document，恢复时仍使用原配对。
    const body = createComponent<PivProps>(Piv, {
      use: plugins.body,
      if: hasContent,
      id: tooltipId,
      class: 'Tooltip',
      htmlProps: { role: 'tooltip' },
      on: { pointerenter: enter, pointerleave: leave },
      children: content,
    })
    const { insertAfter } = createPivStructure(domProxy)
    insertAfter(body)
    addProps({
      use: plugins.trigger,
      htmlProps: { 'aria-describedby': state(hasContent, present => present ? tooltipId : undefined) },
      on: {
        pointerenter: enter,
        pointerleave: leave,
        focusin: () => {
          focused = true
          open()
        },
        focusout: () => {
          focused = false
          if (!hovered) leave()
        },
        click: () => {
          open()
        },
        keydown: ({ event }) => {
          if (event.key === 'Escape') dismiss()
        },
      },
    })
    return {
      isOpen: controller.isOpen,
      showPopover: open,
      hidePopover: dismiss,
    }
  },
})

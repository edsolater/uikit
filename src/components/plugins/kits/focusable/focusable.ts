/** 节点焦点能力：统一原生焦点事件、状态与等待挂载后的焦点操作。 */
import { createToggle } from '@/capabilities'
import type { State } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { task, type Task } from '@edsolater/fnkit'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { taskDOMReady } from '../../tools/taskDOMReady'
import './focusable.style'

/** 本次焦点变化的原生节点与事件。 */
export interface FocusableSample {
  element: HTMLElement
  event: FocusEvent
}

/** 焦点状态及业务通知；不改变节点原有的键盘导航顺序。 */
export interface FocusableOptions {
  /** 构建时固定的外观开关；true 只提供能力，不贡献或清除宿主外观。 */
  $headless?: boolean
  initialFocused?: boolean
  /** 同时感知后代焦点，供 clickable 等容器能力组合。 */
  includeChildren?: boolean
  /**
   * 获得焦点时触发。
   * @param sample - 聚焦节点及事件
   */
  onFocus?: (sample: FocusableSample) => void
  /**
   * 失去焦点时触发。
   * @param sample - 失焦节点及事件
   */
  onBlur?: (sample: FocusableSample) => void
}

/** 独立焦点状态与真实 DOM 操作。 */
export interface FocusableController {
  focused: State<boolean>
  focus: Task<boolean>
  blur: Task<boolean>
}

/**
 * 配置节点焦点能力，原生聚焦先更新状态，原生失焦业务完成后再关闭状态。
 * focus／blur 任务等待节点挂载后执行，不添加 tabIndex 或点击语义。
 * 详细行为见 [焦点能力](./focusable.spec.md)。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: focusable_, controller: { focus } } = configPlugin(focusable)
 * render(() => <Piv as="input" use={focusable_} />, host) // host 已在页面上
 * await focus().result // 聚焦成功时为 true
 */
export const focusable = createInactivePlugin<FocusableOptions, FocusableController>({
  name: 'focusable',
  // 跟踪焦点并接入节点的聚焦操作
  pluginCore({ pluginOptions: options, addProps, addController, domProxy }) {
    const [focused, control] = createToggle(options.initialFocused ?? false)
    const taskDOMReady_ = taskDOMReady(domProxy)
    const onFocus = (sample: FocusableSample) => {
      control.turnOn()
      options.onFocus?.(sample)
    }
    const onBlur = (sample: FocusableSample) => {
      options.onBlur?.(sample)
      control.turnOff()
    }
    addProps({
      htmlProps: { 'data-focused': focused },
      on: options.includeChildren
        ? { focusin: onFocus, focusout: onBlur }
        : { focus: onFocus, blur: onBlur },
    })
    if (!options.$headless) {
      /** 默认只显示自身的焦点提示，容器可同时显示内部焦点。 */
      const scope = options.includeChildren ? 'within' : 'self'
      addProps({
        style: declareTokenStyles({ 'focusable-scope': scope }),
        htmlProps: { 'data-focusable-appearance': scope },
      })
    }
    const members: FocusableController = {
      focused,
      focus: task(
      // 同步聚焦状态并确认节点获得焦点
      ({ el }) => {
        control.turnOn()
        el.focus()
        return el.matches(':focus')
      }, { plugin: [taskDOMReady_] }),
      blur: task(
      // 清除聚焦状态并确认节点失焦
      ({ el }) => {
        control.turnOff()
        el.blur()
        return !el.matches(':focus')
      }, { plugin: [taskDOMReady_] }),
    }
    addController({ focus: members.focus, blur: members.blur })
    return members
  },
})

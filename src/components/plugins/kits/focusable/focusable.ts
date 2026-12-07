/** 节点焦点能力：统一原生焦点事件、状态与等待挂载后的焦点操作。 */
import { createToggle } from '@/capabilities'
import type { State } from '@/foundation'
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
  onFocus?: (sample: FocusableSample) => void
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
 * const { plugin: letFocusable, controller: { focus } } = focusable()
 * <Piv as="input" use={letFocusable} />
 * await focus().result
 */
export const focusable = createInactivePlugin<FocusableOptions, FocusableController>({
  name: 'focusable',
  pluginCore({ pluginOptions: options, addProps, domProxy }) {
    const [focused, control] = createToggle(options.initialFocused ?? false)
    const afterDomMount = taskDOMReady(domProxy)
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
      addProps({
        htmlProps: {
          'data-focusable-appearance': options.includeChildren ? 'within' : 'self',
        },
      })
    }
    return {
      focused,
      focus: task(({ el }) => {
        control.turnOn()
        el.focus()
        return el.matches(':focus')
      }, { plugin: [afterDomMount] }),
      blur: task(({ el }) => {
        control.turnOff()
        el.blur()
        return !el.matches(':focus')
      }, { plugin: [afterDomMount] }),
    }
  },
})

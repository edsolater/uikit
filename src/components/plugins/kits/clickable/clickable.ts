/** 点击节点的交互算法。
 *
 * 在当前节点组合 hover、焦点、按压与键盘点击。
 *
 * 每次配置构建独立状态和完整功能成员；节点接入只提供元素引用。
 */
import { createToggle } from '@/capabilities'
import type { State } from '@/foundation'
import { task, type Task } from '@edsolater/fnkit'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { taskDOMReady } from '../../tools/taskDOMReady'
import { hoverable } from '../hoverable/hoverable'

/** 点击能力的配置。 */
export interface ClickableOptions {
  componentName?: string
  tabIndex?: number
  initialHovered?: boolean
  initialFocused?: boolean
  initialPressed?: boolean
  onClick?: (event: MouseEvent) => void
}

/** 节点点击功能。 */
export interface ClickableController {
  hovered: State<boolean>
  focused: State<boolean>
  pressed: State<boolean>
  hover: Task<void>
  unhover: Task<void>
  toggleHover: Task<void>
  resetHover: Task<void>
  /** 更新焦点状态，并尝试让节点获得真实焦点。 */
  focus: Task<boolean>
  /** 更新焦点状态，并尝试移除节点的真实焦点。 */
  blur: Task<boolean>
  press: Task<void>
  release: Task<void>
  /** 对可点击的节点发起原生点击。 */
  click: Task<boolean>
}

/**
 * 配置点击能力；悬停子能力在同一节点执行并提供同一份功能成员。
 *
 * DOM 任务等待节点首次挂载，每次调用返回独立 TaskResult。
 * @example
 * const { controller } = clickable()
 * const focused = await controller.focus().result
 */
export const clickable = createInactivePlugin<
  ClickableOptions,
  ClickableController
>({
  name: 'clickable',
  pluginCore({
    pluginOptions: options,
    addProps,
    domProxy,
  }): ClickableController {
    const { plugin: hoverPlugin, controller: hoverControl } = hoverable({
      componentName: options.componentName,
      initialHovered: options.initialHovered,
    })
    const [focused, focusControl] = createToggle(
      options.initialFocused ?? false,
    )
    const [pressed, pressControl] = createToggle(
      options.initialPressed ?? false,
    )
    /** Task 插件，等节点挂载后再进入业务操作。 */
    const afterDomMount = taskDOMReady(domProxy)
    const members: ClickableController = {
      hovered: hoverControl.hovered,
      focused,
      pressed,
      hover: task(hoverControl.hover),
      unhover: task(hoverControl.unhover),
      toggleHover: task(hoverControl.toggleHover),
      resetHover: task(hoverControl.resetHover),
      focus: task(({ el }) => {
        focusControl.turnOn()
        el.focus()
        return el.matches(':focus')
      }, { plugin: [afterDomMount] }),
      blur: task(({ el }) => {
        focusControl.turnOff()
        el.blur()
        return !el.matches(':focus')
      }, { plugin: [afterDomMount] }),
      press: task(pressControl.turnOn),
      release: task(pressControl.turnOff),
      click: task(({ el }) => {
        if (el.matches(':disabled')) return false
        el.click()
        return true
      }, { plugin: [afterDomMount] }),
    }
    addProps({ is: hoverPlugin })
    addProps({
      htmlProps: {
        'tabIndex': options.tabIndex ?? 0,
        'data-plugin': {
          mergable: options.componentName
            ? `${options.componentName}:clickable`
            : 'clickable',
        },
        'data-focused': focused,
        'data-pressed': pressed,
      },
      on: {
        click: ({ event }) => options.onClick?.(event),
        focusin: focusControl.turnOn,
        focusout: focusControl.turnOff,
        pointerdown: pressControl.turnOn,
        pointerup: pressControl.turnOff,
        pointercancel: pressControl.turnOff,
        keyup: ({ event, element: current }) => {
          if (
            current.nodeName !== 'BUTTON' &&
            (event.key === 'Enter' || event.key === ' ')
          )
            current.click()
        },
      },
    })
    return members
  },
})

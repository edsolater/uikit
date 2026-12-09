/** 点击节点的交互算法。
 *
 * 在当前节点组合 hover、焦点、按压与键盘点击。
 *
 * 每次配置构建独立状态和完整功能成员；节点接入只提供元素引用。
 */
import { createToggle } from '@/capabilities'
import type { State } from '@/foundation'
import { isPromiseLike } from '@/foundation/createState/promise-like'
import { task, type Task } from '@edsolater/fnkit'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { taskDOMReady } from '../../tools/taskDOMReady'
import { hoverable } from '../hoverable/hoverable'
import { focusable } from '../focusable/focusable'
import type { EventCallback } from '../../../Piv/on/event-listeners'

/**
 * 接入 Enter 和空格激活。原生按钮和有 href 的链接沿用浏览器的键盘行为。
 * 其他当前支持的宿主由本函数生成 click，键盘与鼠标共用同一激活路径。
 */
export const clickFromKeyboard: EventCallback<'keyup'> = ({ event, element }) => {
  if (element.matches('button, a[href]')) return
  if (event.key === 'Enter' || (event.key === ' ' && !element.matches('a[role="link"]'))) element.click()
}

/** 点击能力的配置。 */
export interface ClickableOptions {
  /** 构建时固定；只控制 clickable 自己选择的外观。 */
  $headless?: boolean
  componentName?: string
  tabIndex?: number
  initialHovered?: boolean
  initialFocused?: boolean
  initialPressed?: boolean
  /** 动作进行期间忽略同一实例的重复激活。 */
  preventReentry?: boolean
  onClick?: (event: MouseEvent) => unknown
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
 * 组件声明可点击的唯一插件。一并接入 Focusable，使点击目标也能聚焦。
 * `on.click` 用于订阅事件。组件具备完整点击能力时，通过 `use={clickable(...)}` 声明。
 * 对原生按钮，插件接收浏览器已有的激活，同样通过此入口交付点击。
 * DOM 任务等待节点首次挂载，每次调用返回独立 TaskResult。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: letClickable, controller: { focus } } = clickable()
 * <Card use={letClickable}>信息</Card>
 * const didFocus = await focus().result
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
    const { plugin: letHoverable, controller: hoverControl } = hoverable({
      componentName: options.componentName,
      initialHovered: options.initialHovered,
    })
    const { plugin: letFocusable, controller: focusControl } = focusable({
      $headless: true,
      initialFocused: options.initialFocused,
      includeChildren: true,
    })
    // 内部只提供焦点行为；clickable 自己选择覆盖后代的共享外观。
    if (!options.$headless) {
      addProps({ htmlProps: { 'data-focusable-appearance': 'within' } })
    }
    const [pressed, pressControl] = createToggle(
      options.initialPressed ?? false,
    )
    /** Task 插件，等节点挂载后再进入业务操作。 */
    const afterDomMount = taskDOMReady(domProxy)
    const members: ClickableController = {
      hovered: hoverControl.hovered,
      focused: focusControl.focused,
      pressed,
      hover: task(hoverControl.hover),
      unhover: task(hoverControl.unhover),
      toggleHover: task(hoverControl.toggleHover),
      resetHover: task(hoverControl.resetHover),
      focus: focusControl.focus,
      blur: focusControl.blur,
      press: task(pressControl.turnOn),
      release: task(pressControl.turnOff),
      click: task(({ el }) => {
        if (el.matches(':disabled')) return false
        el.click()
        return true
      }, { plugin: [afterDomMount] }),
    }
    let activating = false
    function activate(event: MouseEvent) {
      if (event.defaultPrevented) return
      if (activating) {
        event.preventDefault()
        return
      }

      activating = options.preventReentry === true
      let waitsForCompletion = false
      try {
        const result = options.onClick?.(event)
        waitsForCompletion = activating && isPromiseLike(result)
        if (waitsForCompletion) {
          void Promise.resolve(result).then(
            () => { activating = false },
            error => {
              activating = false
              reportError(error)
            },
          )
        }
      } finally {
        if (!waitsForCompletion) activating = false
      }
    }

    addProps({ use: [letHoverable, letFocusable] })
    addProps({
      htmlProps: {
        // 缺省焦点顺序只在宿主没有提供值时生效。
        'tabIndex': options.tabIndex ?? ((previous?: number) => previous ?? 0),
        'data-plugin': {
          mergable: options.componentName
            ? `${options.componentName}:clickable`
            : 'clickable',
        },
        'data-pressed': pressed,
      },
      on: {
        click: { passive: !options.preventReentry, callback: ({ event }) => activate(event) },
        pointerdown: pressControl.turnOn,
        pointerup: pressControl.turnOff,
        pointercancel: pressControl.turnOff,
        keyup: clickFromKeyboard,
      },
    })
    return members
  },
})

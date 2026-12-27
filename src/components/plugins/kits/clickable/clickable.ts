/** 点击节点的交互算法。
 *
 * 在当前节点组合 hover、焦点、按压与键盘点击。
 *
 * 每次配置构建独立状态和完整功能成员；节点接入只提供元素引用。
 */
import { createToggle } from '@/capabilities'
import type { State } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { isPromiseLike } from '@/foundation/createState/promise-like'
import { task, type Task } from '@edsolater/fnkit'
import { configPlugin } from '../../tools/configPlugin'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { taskDOMReady } from '../../tools/taskDOMReady'
import { hoverable } from '../hoverable/hoverable'
import { focusable } from '../focusable/focusable'
import type { EventCallback } from '../../../Piv/on/event-listeners'

// 接入 Enter 和空格激活。原生按钮和有 href 的链接沿用浏览器的键盘行为
export const clickFromKeyboard: EventCallback<'keyup'> = ({ event, element }) => {
  if (element.matches('button, a[href]')) return
  if (event.key === 'Enter' || (event.key === ' ' && !element.matches('a[role="link"]'))) element.click()
}

/** 点击能力的配置。 */
export interface ClickableOptions {
  /** 构建时固定；只控制 clickable 自己选择的外观。 */
  $headless?: boolean
  tabIndex?: number
  initialHovered?: boolean
  initialFocused?: boolean
  initialPressed?: boolean
  /** 动作进行期间忽略同一实例的重复激活。 */
  preventReentry?: boolean
  /**
   * 处理节点点击。
   * @param event - 原始点击事件
   * @returns 启用 preventReentry 时，返回 Promise 可阻止完成前再次点击
   */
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
 * const { plugin: clickable_, controller: { focus } } = configPlugin(clickable)
 * render(() => <Card use={clickable_}>信息</Card>, host) // host 已在页面上
 * const didFocus = await focus().result // 聚焦成功时为 true
 */
export const clickable = createInactivePlugin<
  ClickableOptions,
  ClickableController
>({
  name: 'clickable',
  // 为节点接入鼠标和键盘激活，联动悬停与焦点
  pluginCore({
    pluginOptions: options,
    addProps,
    addController,
    domProxy,
  }): ClickableController {
    const { plugin: hoverable_, controller: hoverControl } = configPlugin(hoverable, {
      initialHovered: options.initialHovered,
    })
    const { plugin: focusable_, controller: focusControl } = configPlugin(focusable, {
      $headless: true,
      initialFocused: options.initialFocused,
      includeChildren: true,
    })
    // 内部只提供焦点行为；clickable 自己选择覆盖后代的共享外观。
    if (!options.$headless) {
      addProps({
        style: declareTokenStyles({ 'focusable-scope': 'within' }),
        htmlProps: { 'data-focusable-appearance': 'within' },
      })
    }
    const [pressed, pressControl] = createToggle(
      options.initialPressed ?? false,
    )
    /** Task 插件，等节点挂载后再进入业务操作。 */
    const taskDOMReady_ = taskDOMReady(domProxy)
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
      click: task(
      // 跳过禁用节点，其余触发原生点击
      ({ el }) => {
        if (el.matches(':disabled')) return false
        el.click()
        return true
      }, { plugin: [taskDOMReady_] }),
    }
    /** 开启防重入时，从调用 onClick 前一直锁到动作结束。 */
    let activationLocked = false
    /**
     * 忽略已取消的事件，其余点击交给 onClick。
     * 开启防重入时，重复点击会被取消。同步返回或抛错时立即解锁，
     * 返回类 Promise 时等它完成再解锁，失败时通过 reportError 报告错误。
     * @param event - 触发激活的原生事件
     * @example
     * activate(event) // 已取消的事件不会再触发动作
     */
    function activate(event: MouseEvent) {
      if (event.defaultPrevented) return
      if (activationLocked) {
        event.preventDefault()
        return
      }

      activationLocked = options.preventReentry === true
      let waitsForCompletion = false
      try {
        const result = options.onClick?.(event)
        waitsForCompletion = activationLocked && isPromiseLike(result)
        if (waitsForCompletion) {
          void Promise.resolve(result).then(
            () => { activationLocked = false },
            // 解除激活锁并报告异步错误
            error => {
              activationLocked = false
              reportError(error)
            },
          )
        }
      } finally {
        if (!waitsForCompletion) activationLocked = false
      }
    }

    addProps({ use: [hoverable_, focusable_] })
    addProps({
      htmlProps: {
        // 缺省焦点顺序只在宿主没有提供值时生效。
        'tabIndex': options.tabIndex ?? ((previous?: number) => previous ?? 0),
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
    addController({ click: members.click })
    return members
  },
})

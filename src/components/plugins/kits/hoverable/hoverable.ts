/** Hoverable Plugin：感知并控制一个 Piv 的 hover 状态。 */
import { createToggle } from '@/capabilities'
import type { State } from '@/foundation'
import { createInactivePlugin } from '../../tools/createInactivePlugin'

export interface HoverableOptions {
  initialHovered?: boolean
}

export interface HoverableController {
  /** 当前是否悬停。 */
  hovered: State<boolean>

  /** 将悬停状态设为 true。 */
  hover(): void

  /** 将悬停状态设为 false。 */
  unhover(): void

  /**
   * 切换悬停状态。
   */
  toggleHover(): void
  /**
   * 恢复初始悬停状态，未指定 initialHovered 时恢复为 false。
   */
  resetHover(): void
}

/**
 * 配置节点的独立悬停状态与控制方法。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: hoverable_ } = configPlugin(hoverable)
 * const view = <Piv use={hoverable_}>感知悬停</Piv>
 */
export const hoverable = createInactivePlugin<
  HoverableOptions,
  HoverableController
>({
  name: 'hoverable',
  // 跟踪指针进入和离开
  pluginCore({ pluginOptions: options, addProps }): HoverableController {
    const [hovered, hoveredControl] = createToggle(
      options.initialHovered ?? false,
    )
    const controller: HoverableController = {
      hovered,
      hover: hoveredControl.turnOn,
      unhover: hoveredControl.turnOff,
      toggleHover: hoveredControl.toggle,
      resetHover: hoveredControl.reset,
    }
    addProps({
      htmlProps: {
        'data-hovered': hovered,
      },
      on: { pointerenter: controller.hover, pointerleave: controller.unhover },
    })
    return controller
  },
})

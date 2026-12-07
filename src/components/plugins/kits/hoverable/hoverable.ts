/** Hoverable Plugin：感知并控制一个 Piv 的 hover 状态。 */
import { createToggle } from '@/capabilities'
import type { State } from '@/foundation'
import { createInactivePlugin } from '../../tools/createInactivePlugin'

export interface HoverableOptions {
  componentName?: string
  initialHovered?: boolean
}

export interface HoverableController {
  /** Controller 面板：当前是否处于 hover 状态。 */
  hovered: State<boolean>

  /** Controller 按钮：进入 hover 状态。 */
  hover(): void

  /** Controller 按钮：离开 hover 状态。 */
  unhover(): void

  toggleHover(): void
  resetHover(): void
}

/**
 * 配置节点的独立悬停状态与控制方法。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: letHoverable } = hoverable()
 * <Piv use={letHoverable}>感知悬停</Piv>
 */
export const hoverable = createInactivePlugin<
  HoverableOptions,
  HoverableController
>({
  name: 'hoverable',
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
        'data-plugin': {
          mergable: toPluginName(options.componentName, 'hoverable'),
        },
        'data-hovered': hovered,
      },
      on: { pointerenter: controller.hover, pointerleave: controller.unhover },
    })
    return controller
  },
})

function toPluginName(componentName: string | undefined, pluginName: string) {
  return componentName ? `${componentName}:${pluginName}` : pluginName
}

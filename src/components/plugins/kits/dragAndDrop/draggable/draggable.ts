/** 让节点跟随指针拖动。
 *
 * 在配置时准备拖动状态与完整控制入口，节点接入时建立 Pointer 拖动事务。
 *
 * 页面内匹配使用组合构建的内部身份；独立调用时内部身份为 undefined。
 */
import { createState, type State } from '@/foundation'
import { createToggle } from '@/capabilities'
import {
  createInactivePlugin,
  type PluginCoreContext,
} from '../../../tools/createInactivePlugin'
import { createPointerDrag, type PointerDrag } from './pointer-drag'
import './draggable.style'

export interface DraggableOptions {
  /** 当前拖动携带的数据包。 */
  payload: unknown
  disabled?: boolean
  /** 默认提升并移动来源。设为 false 时来源留在原位，仍参与命中和投放。 */
  moveSource?: boolean
  /** 指针移动多少 CSS px 后开始拖动，默认 0。 */
  activationDistance?: number
  /** 激活时是否立即承接阈值前累计的位移，默认 true。 */
  activationJump?: boolean
}

export interface DraggableController {
  /** 当前是否允许开始新的拖动。 */
  enabled: State<boolean>
  /** 正在拖动 */
  dragging: State<boolean>
  /**
   * 允许从该节点开始拖动。
   */
  enable(): void
  /** 禁用拖动 */
  disable(): void
}

/**
 * 配置拖动能力；首次取得节点后建立 Pointer 事务，构建作用域退出时取消并释放。
 * @param arg1 - 拖动配置与节点声明入口
 * @returns 拖动状态和控制入口
 * @example
 * draggablePluginCore(context) // 挂载后可以拖动节点
 */
export function draggablePluginCore({
  pluginOptions: options,
  addProps,
  id,
}: PluginCoreContext<DraggableOptions>): DraggableController {
  // 准备启用开关与拖动状态，供交互判断和外部 Controller 共用。
  const [enabled, enabledControl] = createToggle(!(options.disabled ?? false))

  // 状态记录:正在拖动
  const dragging = createState(false)

  let pointerDrag: PointerDrag | undefined

  // 用指针事件启动拖动，禁用浏览器原生拖放。
  addProps({
    // 绑定拖动节点，节点退出时取消未完成的拖动
    domRef: target => {
      const session = createPointerDrag({
        target,
        id,
        payload: options.payload,
        moveSource: options.moveSource,
        activationDistance: Math.max(0, options.activationDistance ?? 0),
        activationJump: options.activationJump ?? true,
        enabled: enabled.accessor,
        onDraggingChange: dragging.set,
      })
      pointerDrag = session
      return () => {
        session.cancel()
        // 跨组时新宿主可能先接入，旧宿主只清理自己的会话。
        if (pointerDrag === session) pointerDrag = undefined
      }
    },
    htmlProps: { draggable: false },
    on: {
      dragstart: {
        passive: false,
        callback: ({ preventDefault }) => preventDefault(),
      },
      pointerdown: {
        passive: false,
        callback: ({ event }) => {
          pointerDrag!.start(event)
        },
      },
    },
  })

  // 返回启用状态、拖动状态和开关方法
  return {
    enabled,
    dragging,
    enable: enabledControl.turnOn,
    // 禁止后续拖动，并同步取消当前事务
    disable() {
      enabledControl.turnOff()
      pointerDrag?.cancel()
    },
  }
}

/**
 * 在组件内配置页面内拖动能力，构建独立的状态与控制入口。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: draggable_ } = configPlugin(draggable, { payload: item })
 * const view = <Card use={draggable_}>拖动材料</Card>
 */
export const draggable = createInactivePlugin({
  name: 'draggable',
  pluginCore: draggablePluginCore,
})

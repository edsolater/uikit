/** 让节点接收页面内拖动和外部拖放。
 *
 * 配置时准备接收状态与完整控制入口；元素接入时登记内部目标并接入外部材料监听。
 *
 * 页面内材料按组合构建的内部身份配对，外部材料由目标的启用状态和 accepts 判断。
 */
import { createState, source, val, type State } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import './droppable.style'
import { createToggle } from '@/capabilities'
import {
  createInactivePlugin,
  type PluginCoreContext,
} from '../../../tools/createInactivePlugin'
import { registerInternalDropTarget } from '../../dragSession'
import { createExternalDropListeners } from './external-drop-listeners'
import { createInternalDropContext, type DropContext, type InternalDropContext } from './dropContext'

export interface DroppableOptions {
  disabled?: boolean
  /**
   * 页面内拖动命中可接收位置时逐次通知，失去落点时清空预览。
   * @param context - 当前可接收的位置，退出或取消时为 undefined
   */
  onPreview?: (context: InternalDropContext | undefined) => void
  /** 只作用于系统外部原生拖放。 */
  dropEffect?: DataTransfer['dropEffect']
  /**
   * 判断是否允许放入。
   * @param context - 拖入的数据和目标信息
   * @returns 允许放入时为真
   */
  accepts?: (context: DropContext) => boolean
  /**
   * 接收通过检查的拖放内容。
   * @param context - 本次放入的数据和目标信息
   */
  onDrop?: (context: DropContext) => void
}

export interface DroppableController {
  /** 当前是否参与命中与接收。 */
  enabled: State<boolean>
  /** 指针或外部材料当前位于目标上方，包括不可接收的情况。 */
  hovering: State<boolean>
  /** 当前悬停材料是否可接收；页面内材料还须匹配内部组身份。 */
  acceptable: State<boolean>
  /**
   * 允许该节点接收拖放。
   */
  enable(): void
  /** 停止接收，并清除当前悬停状态。 */
  disable(): void
}

/**
 * 让节点接收拖放。节点挂载时登记，解绑时注销。
 * @param arg1 - 接收规则和节点声明入口
 * @returns 接收区域的控制器
 * @example
 * <Piv use={droppable({ onDrop: receive })}>放到这里</Piv> // 接受拖放后调用 receive
 */
export function droppablePluginCore({
  pluginOptions: options,
  addProps,
  id,
}: PluginCoreContext<DroppableOptions>): DroppableController {
  const [enabled, enabledControl] = createToggle(!(options.disabled ?? false))
  const hovering = createState(false)
  const acceptable = createState(false)
  let previewing = false
  /** 外部文件同样能被接收，只有页面内的预览需要撤回。 */
  const clearPreview = () => {
    if (!previewing) return
    previewing = false
    options.onPreview?.(undefined)
  }
  /**
   * 清空当前目标的悬停与接收状态。
   */
  const resetHover = () => {
    clearPreview()
    hovering.set(false)
    acceptable.set(false)
  }
  /**
   * 标记拖动项已悬停在目标上。
   * @param accepted - 目标能否接收这次拖放
   */
  const showHover = (accepted: boolean) => {
    hovering.set(true)
    acceptable.set(accepted)
  }
  /**
   * 判断目标能否接收这次拖放。
   * @param context - 拖动的数据、目标元素和当前事件
   * @returns 目标已启用且通过接收检查时为 true，没设检查时只看是否启用
   */
  const acceptsDrop = (context: DropContext) =>
    val(enabled) && (options.accepts?.(context) ?? true)
  const onDrop = (context: DropContext) => options.onDrop?.(context)

  // 声明外部拖放监听与状态。
  addProps({
    // 同步登记真实节点；绑定退出时注销并清空该目标的悬停状态
    domRef: target => {
      const unregister = registerInternalDropTarget({
        target,
        id,
        enabled: enabled.accessor,
        accepts(drag, event) {
          return acceptsDrop(createInternalDropContext(drag, event, target))
        },
        // 在同一目标内移动时也更新落点预览。
        hover(accepted, drag, event) {
          showHover(accepted)
          if (!accepted) return clearPreview()
          previewing = true
          options.onPreview?.(createInternalDropContext(drag, event, target))
        },
        leave: resetHover,
        drop(drag, event) {
          onDrop(createInternalDropContext(drag, event, target))
        },
      })
      return () => {
        unregister()
        resetHover()
      }
    },
    style: declareTokenStyles({
      'drop-hovering': source(hovering, value => value ? 1 : 0),
      'drop-acceptable': source(acceptable, value => value ? 1 : 0),
    }),
    htmlProps: {
      'data-drop-hovering': hovering,
      'data-drop-acceptable': acceptable,
    },
    on: createExternalDropListeners({
      dropEffect: options.dropEffect,
      enabled: enabled.accessor,
      accepts: acceptsDrop,
      onDrop,
      showHover,
      resetHover,
    }),
  })
  return {
    enabled,
    hovering,
    acceptable,
    enable: enabledControl.turnOn,
    // 停止接收，并立即清空当前悬停
    disable() {
      enabledControl.turnOff()
      resetHover()
    },
  }
}

/**
 * 在组件内配置材料接收能力，构建独立的状态与控制入口。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: droppable_ } = configPlugin(droppable, { onDrop: receive })
 * const view = <Card use={droppable_}>接收材料</Card>
 */
export const droppable = createInactivePlugin({
  name: 'droppable',
  pluginCore: droppablePluginCore,
})

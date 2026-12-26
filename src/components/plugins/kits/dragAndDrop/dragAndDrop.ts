/** 拖放组合式 Kit。 */
import { createInactivePlugins } from '../../tools/createInactivePlugins'
import { draggablePluginCore } from './draggable/draggable'
import { droppablePluginCore } from './droppable/droppable'

/**
 * 组织拖动与接收角色，每次组合调用在内部创建共享身份。
 * 角色字段保持原名，保存角色 Plugin 时使用下划线后缀。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugins: { draggable: { plugin: draggable_ }, droppable: { plugin: droppable_ } } } = configPlugin(dragAndDrop, {
 *   draggable: { payload: item }, droppable: { onDrop: receive },
 * })
 * const view = <><Card use={draggable_}>材料</Card><Card use={droppable_}>接收</Card></>
 */
export const dragAndDrop = createInactivePlugins({
  draggable: { name: 'draggable', pluginCore: draggablePluginCore },
  droppable: { name: 'droppable', pluginCore: droppablePluginCore },
})

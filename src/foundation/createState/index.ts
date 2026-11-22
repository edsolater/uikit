/** State 领域的公开入口，汇总实例、构建、读取、转换与插件契约。 */
export * from './source'
export type { State } from './state'
export {
  defineStatePlugin,
  type StatePlugin,
  type StatePluginContext,
  type StatePluginMemberTypes,
  type StatePluginWithMemberTypes,
} from './plugins/state-plugin'
export * from './plugins/stateHistoryStack'
export * from './read'
export { createState } from './tools/createState'
export { state } from './tools/state'
export { withDefault } from './tools/with-default'
export { toStateString } from './tools/to-state-string'
export { isState } from './state'

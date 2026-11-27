/** State 领域的公开入口，汇总实例、构建、读取、转换与插件契约。 */
export { isState } from './core'
export type { State } from './state-proxy'
export { undefinedState } from './state-proxy'
export {
  defineStatePlugin,
  type StatePlugin,
  type StatePluginContext,
  type StatePluginMemberTypes,
  type StatePluginWithMemberTypes,
} from './plugins/state-plugin'
export * from './plugins/stateHistoryStack'
export * from './tools/val'
export * from './tools/slice'
export * from './source'
export { createState } from './tools/createState'
export { createStateFromSignal } from './tools/createStateFromSignal'
export { createStateFromAccessor } from './tools/createStateFromAccessor'
export { state } from './tools/state'
export { source } from './tools/source'
export { set } from './tools/set'
export { toStateString } from './tools/to-state-string'
export { withDefault } from './tools/with-default'
export { src } from './tools/src'
export { check } from './tools/check'

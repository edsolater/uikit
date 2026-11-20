/**
 * State 历史插件。
 *
 * 每次安装独立保存已经生效的旧值，通过 `prev` 提供最近一项。
 *
 * 调用方可以就地读取历史，State 本身继续持有当前值。
 */

import {
  defineStatePlugin,
  type StatePluginContext,
  type StatePluginMemberTypes,
  type StatePluginWithMemberTypes,
} from '../../state'

/** 已生效的旧值，最近一项位于栈顶。 */
interface HistoryEntry<T> {
  value: T
  previous: HistoryEntry<T> | undefined
}

/** History 安装到 State 后提供的历史成员。 */
type HistoryMembers<T> = { get prev(): T | undefined }

interface HistoryMemberTypes extends StatePluginMemberTypes {
  members: HistoryMembers<this['value']>
}

/** 配置后的 History，可安装到不同值类型的 State。 */
interface StateHistoryStack extends StatePluginWithMemberTypes<HistoryMemberTypes> {
  withConfig(): StateHistoryStack
  controller: object
  get plugin(): this
  exec<T>(context: StatePluginContext<T>): HistoryMembers<T>
}

/**
 * 安装独立历史。初次生效的值建立起点，后续生效时将旧值入栈。
 */
export const stateHistoryStack: StateHistoryStack = defineStatePlugin({
  defaults: {},
  controller: () => ({}),
  exec<T>({ trackChanges }: StatePluginContext<T>) {
    const history = trackChanges<HistoryEntry<T> | undefined>(
      undefined,
      (previous, _current, stack) => ({ value: previous, previous: stack }),
    )
    return {
      get prev() {
        return history()?.value
      },
    }
  },
})

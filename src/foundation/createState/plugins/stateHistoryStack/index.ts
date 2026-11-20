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

/** 每次值生效时压入上一值。链表留在插件内部，`prev` 只读栈顶。 */
interface HistoryEntry<T> {
  value: T
  previous: HistoryEntry<T> | undefined
}

/** History 安装到 State 后提供的历史成员。 */
type HistoryMembers<T> = { get prev(): T | undefined }

/** 将宿主的值类型带入 prev，同一插件可用于不同类型的 State。 */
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
 * 需要比较当前值和上一次生效的值时，将插件传给 createState。
 * 初次生效时 prev 为 undefined，之后可响应式读取。每个 State 的历史独立。
 *
 * @example
 * import { createState, flush, stateHistoryStack } from '@edsolater/uikit'
 *
 * const count = createState(2, { plugin: [stateHistoryStack] })
 * count.set(5)
 * flush() // 在示例中显式提交本轮更新
 * count.prev // 2
 *
 * @see [使用场景与记录规则](./README.md)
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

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
} from '../state-plugin'

/** 每次值生效时压入上一值。链表留在插件内部，`prev` 只读栈顶。 */
interface HistoryEntry<T> {
  /** 这次压入历史的旧值。 */
  value: T

  /** 更早写入的历史记录，第一条记录没有前项。 */
  previous: HistoryEntry<T> | undefined
}

/** History 安装到 State 后提供的历史成员。 */
type HistoryMembers<T> = {
  /**
   * 读取上一次生效的值。
   * @returns 上一个值，首次变化前为 undefined
   */
  get prev(): T | undefined
}

/** 将宿主的值类型带入 prev，同一插件可用于不同类型的 State。 */
interface HistoryMemberTypes extends StatePluginMemberTypes {
  /** 使用宿主值类型实例化的历史成员。 */
  members: HistoryMembers<this['value']>
}

/** 配置后的 History，可安装到不同值类型的 State。 */
interface StateHistoryStack extends StatePluginWithMemberTypes<HistoryMemberTypes> {
  /**
   * 创建独立的历史插件实例。
   * @returns 单独记录历史的新插件
   */
  withConfig(): StateHistoryStack

  /** 历史插件的控制接口，目前不含控制操作。 */
  controller: object

  /**
   * 取得当前插件。
   * @returns 已配置好、可直接安装的插件本身
   */
  get plugin(): this

  /**
   * 接收宿主并为该宿主建立历史记录。
   * @param context - 当前 State 提供的能力
   * @returns 要装到实例上的成员
   */
  exec<T>(context: StatePluginContext<T>): HistoryMembers<T>
}

/**
 * 需要比较当前值和上一次生效的值时，将插件传给 createState。
 * 初次生效时 prev 为 undefined，之后可响应式读取。每个 State 的历史独立。
 *
 * @example
 * const count = createState(2, { plugin: [stateHistoryStack] })
 * count.set(5)
 * flush()
 * count.prev // 2
 *
 * @see [使用场景与记录规则](./README.md)
 */
export const stateHistoryStack: StateHistoryStack = defineStatePlugin({
  /** 历史插件不需要安装配置。 */
  defaults: {},

  // 历史记录只供读取，不提供控制方法
  controller: () => ({}),

  /**
   * 给当前 State 加上 prev，从第一次值变化开始记录。
   * @param arg1 - 跟踪宿主的值变化
   * @returns prev 属性，读取上一次生效的值
   * @example
   * stateHistoryStack.exec(context).prev // 首次变化前为 undefined
   */
  exec<T>({ trackChanges }: StatePluginContext<T>) {
    /** 当前 State 的历史记录，栈顶是上一次的值。 */
    const history = trackChanges<HistoryEntry<T> | undefined>(
      undefined,
      (previous, _current, stack) => ({ value: previous, previous: stack }),
    )

    return {
      /**
       * 读取上一次生效的值。
       * @returns 上一次的值，还没变过时为 undefined
       */
      get prev() {
        return history()?.value
      },
    }
  },
})

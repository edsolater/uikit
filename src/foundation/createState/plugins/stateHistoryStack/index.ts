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
   * 最近一次被替换的生效值，首次读取时没有历史。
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
   */
  withConfig(): StateHistoryStack

  /** 历史插件的控制接口，目前不含控制操作。 */
  controller: object

  /**
   * 已可安装的历史插件本身。
   */
  get plugin(): this

  /**
   * 接收宿主并为该宿主建立历史记录。
   */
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
  /** 历史插件不需要安装配置。 */
  defaults: {},

  /**
   * 历史插件只交付读取入口，控制接口为空。
   */
  controller: () => ({}),

  /**
   * 为当前宿主生成历史读取成员，首次读到生效值时建立记录起点。
   */
  exec<T>({ trackChanges }: StatePluginContext<T>) {
    /** 此宿主的历史栈读取端，栈顶保存上一次生效的值。 */
    const history = trackChanges<HistoryEntry<T> | undefined>(
      undefined,
      (previous, _current, stack) => ({ value: previous, previous: stack }),
    )

    return {
      /**
       * 取得最近一次被替换的生效值。
       */
      get prev() {
        return history()?.value
      },
    }
  },
})

/**
 * State 领域。
 *
 * 本文件定义可写 State，负责节点创建、识别与公共同步交付。
 * 公开读取保留完成值，严格工作推进和来源观察交给核心。
 */
import { callableObjectSymbol, type Subscription } from '@edsolater/fnkit'
import type { MemoOptions, SignalOptions } from 'solid-js'
import type { Source } from './source'
import type { val, Val } from './read'
import { stateSourceAccessor, type StateSourceAccess } from './state-source'
import { createStateCore } from './state-core'
import { stateBrand, stateCore } from './state-node'
export { isState, stateBrand } from './state-node'
import {
  installStatePlugins,
  type InstalledPluginMembers,
  type StatePlugin,
} from './plugins/state-plugin'

export {
  defineStatePlugin,
  type StatePlugin,
  type StatePluginContext,
  type StatePluginMemberTypes,
  type StatePluginWithMemberTypes,
} from './plugins/state-plugin'

type StateSource<T> = Source<T> | (() => Source<T>)
// 来源允许把 State<number> 交给 Source<number | undefined> 的消费者。
// 更新函数沿用 set 方法参数的双变规则，避免相对更新参数使整个 State 变成不变类型。
// 借用来源的调用者遵守节点原值域，扩大消费值域不表示可以反向写入新增的值。
type StateUpdate<T> = Source<T> | { update(previous: T): Source<T> }['update']
export type StateOptions<T> = Pick<MemoOptions<T>, 'name' | 'equals'> &
  Pick<SignalOptions<T>, 'ownedWrite'>

/**
 * 持续响应的原生异步值节点，同时提供同步读取、固定 Promise 切片与显式订阅。
 * 首次未完成交给 Loading，已有完成值在等待期间保留。
 * options 提供 name、equals 和 ownedWrite，不转发所有原生计算配置。
 */
export interface State<T = any> extends PromiseLike<T> {
  /** @deprecated 内部读取入口。业务使用 {@link val} 读取。 */
  _read(): T

  /** 取得当前读取范围的完整结果，后续写入不扩展这个范围。 */
  _slice(): Promise<T>

  /** 订阅成立的更新，回调收到未求值 getter；返回可取消的订阅。 */
  subscribe(callback: (read: () => T) => void): Subscription

  /** 读取当前值，并在响应式作用域中跟踪更新。 */
  (): T

  /** 传递给接受计算函数的入口时，保留 State 的来源身份。 */
  [callableObjectSymbol]: true

  /** 标记可写状态，供 isState 识别。 */
  [stateBrand]: true

  /**
   * 等待当前片段已经提交的工作完成，交付其最终值，后续写入不进入该片段。
   * 同步读取仍可展示已完成的前缀；回调时机和错误传播沿用原生 Promise。
   */
  then: PromiseLike<T>['then']

  /** 写入新来源或根据当前值更新，返回同一个 State。 */
  set(newValue: StateUpdate<T>): this
}

/**
 * 从完整来源创建可写值状态，直接接收普通值、PromiseLike、State 及计算来源。
 * State 来源参与持续派生，Promise 沿原生机制交付完成值；调用方不必先用 val 解包。
 * 写入只改变当前状态，不回写上游；后续上游变化继续驱动计算来源。
 * 每次写入先登记，实际读取时按顺序计算仍有效的待办。
 * 完成值独立保存；新来源等待时继续交付已有完成值，来源完成后才替换它。
 * 成功步骤退出待办，重复读取不会重新执行已经完成的计算。
 * 传入 plugin 时，把各插件提供的属性和方法安装到返回的同一个 State。
 * @example
 * function Component() {
 *   const count = createState(0) // count 是一个 State<number>
 *   return <div>{val(count)}</div>
 * }
 * @example
 * const outside = createState(false)
 * const inside = createState(outside) // State<boolean>，不需要 () => val(outside)
 * inside.set(true) // 不回写 outside
 * @example
 * const count = createState(2, { plugin: [stateHistoryStack] })
 * count.set(5)
 * flush()
 * count.prev // 2
 *
 * @see [State 插件目录](./plugins/README.md)
 */
export function createState<T = unknown>(): State<Val<T> | undefined>
/** 从已有 State 创建映射节点。map 在 untrack 中执行，返回来源仍持续跟随更新。 */
export function createState<T, U>(
  initialValue: State<T>,
  options: StateOptions<Val<U>> & { map: (value: T) => U; plugin?: never },
): State<Val<U>>
export function createState<
  T,
  const Plugins extends StatePlugin<NoInfer<Val<T>>>[],
>(
  initialValue: StateSource<T>,
  options: StateOptions<Val<T>> & {
    plugin: Plugins
  },
): State<Val<T>> & InstalledPluginMembers<Val<T>, Plugins>
export function createState<T>(
  initialValue: StateSource<T>,
  options?: StateOptions<Val<T>> & { plugin?: never },
): State<Val<T>>
export function createState(
  initialValue?: any,
  options: StateOptions<any> & {
    plugin?: StatePlugin<any>[]
    map?: (value: any) => unknown
  } = {},
): State<any> {
  const node = buildStateNodeFromCore(
    createStateCore(initialValue, options, options.map),
  )
  if (options.plugin?.length) installStatePlugins(node, options.plugin)
  return node
}

/**
 * 把核心唯一读写入口装配到同一个 State，then 与外部 slice 共用内部切片。
 */
function buildStateNodeFromCore(
  core: ReturnType<typeof createStateCore>,
): State {
  const thisState: State & StateSourceAccess = Object.assign(core.read, {
    _read: core.read,
    _slice: core.slice,
    subscribe: core.subscribe,
    [stateSourceAccessor]: core.source,
    [callableObjectSymbol]: true,
    [stateBrand]: true,
    then(onfulfilled, onrejected) {
      return thisState._slice().then(onfulfilled, onrejected)
    },
    set(newValue) {
      core.write(newValue)
      return thisState
    },
  } satisfies Pick<State, keyof State> & StateSourceAccess)
  Object.defineProperty(thisState, stateCore, { value: core })
  return thisState
}

/**
 * State 领域。
 *
 * 本文件定义可写 State，提供创建和识别节点的入口。
 */
import { callableObjectSymbol, hasProperty, isTrue } from '@edsolater/fnkit'
import {
  type MemoOptions,
  type SignalOptions,
} from 'solid-js'
import type { Source } from './source'
import type { val, Val } from './read'
import { stateSourceAccessor, type StateSourceAccess } from './state-source'
import { createStateCore, stateQueue } from './state-core'
import { installStatePlugins, type InstalledPluginMembers, type StatePlugin } from './plugins/state-plugin'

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
type StateOptions<T> = Pick<MemoOptions<T>, 'name' | 'equals' | 'loadingValue' | 'unobserved'> &
  Pick<SignalOptions<T>, 'ownedWrite'>

export const stateBrand = Symbol('State')

export interface State<T = any> {
  /** @deprecated 内部读取入口。业务使用 {@link val} 读取。 */
  _read(): T

  /** 读取当前值，并在响应式作用域中跟踪更新。 */
  (): T

  /** 传递给接受计算函数的入口时，保留 State 的来源身份。 */
  [callableObjectSymbol]: true

  /** 标记可写状态，供 isState 识别。 */
  [stateBrand]: true

  /** 写入新来源或根据当前值更新，返回同一个 State。 */
  set(newValue: StateUpdate<T>): this
}

/**
 * 判断一个值是否是我们创造的 state。
 */
export function isState(value: unknown): value is State {
  return hasProperty(value, stateBrand, isTrue)
}

/**
 * 从完整来源创建可写值状态，直接接收普通值、PromiseLike、State、State 及计算来源。
 * State 来源参与持续派生，Promise 完成后继续读取其中的来源；调用方不必先用 val 解包。
 * 写入只改变当前状态，不回写上游；后续上游变化继续驱动计算来源。
 * 每次写入先登记，实际读取时按顺序计算仍有效的待办。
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
export function createState<T, const Plugins extends StatePlugin<NoInfer<Val<T>>>[]>(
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
  options?: StateOptions<any> & { plugin?: StatePlugin<any>[]; map?: (value: any) => unknown },
): State<any> {
  const node = stateFromCore(createStateCore(initialValue, options, options?.map))
  if (options?.plugin?.length) installStatePlugins(node, options.plugin)
  return node
}

/** 创建与派生都把同一套队列读写能力交给节点。派生核心额外登记 mapper。 */
function stateFromCore(core: ReturnType<typeof createStateCore>): State {
  const read = core.read

  const thisState: State & StateSourceAccess = Object.assign(read, {
    _read: read,
    [stateSourceAccessor]: core.source,
    [callableObjectSymbol]: true,
    [stateBrand]: true,
    set(newValue) {
      core.write(newValue)
      return thisState
    },
  } satisfies Pick<State, keyof State> & StateSourceAccess)
  Object.defineProperty(thisState, stateQueue, { value: core.queue })

  return thisState
}

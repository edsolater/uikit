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
import { stateViewBrand, type StateView } from './state-view'
import type { Source } from './source'
import { val, type Val } from './read'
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
type StateUpdate<T> = Source<T> | ((previous: T) => Source<T>)
type StateOptions<T> = Pick<MemoOptions<T>, 'name' | 'equals' | 'loadingValue' | 'unobserved'> &
  Pick<SignalOptions<T>, 'ownedWrite'>

export const stateBrand = Symbol('State')

export interface State<T = any> extends StateView<T> {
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
 * 从完整来源创建可写值状态，直接接收普通值、PromiseLike、State、StateView 及计算来源。
 * StateView 来源参与持续派生，Promise 完成后继续读取其中的来源；调用方不必先用 val 解包。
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
    [stateViewBrand]: true,
    [stateBrand]: true,
    set(newValue) {
      core.write(newValue)
      return thisState
    },
    _map(toNew) {
      return mapStateView(thisState, toNew)
    },
  } satisfies Pick<State, keyof State> & StateSourceAccess)
  Object.defineProperty(thisState, stateQueue, { value: core.queue })

  return thisState
}

/**
 * 创建缓存当前映射结果的 StateView，映射返回的 StateView 会继续跟随其当前值。
 * 派生视图属于创建时的响应式作用域，作用域释放后停止跟随依赖。
 */
export function mapStateView<T, U>(
  view: StateView<T>,
  mapper: (value: T) => U,
): StateView<Val<U>> {
  const core = createStateCore(view, {}, mapper)
  const mappedView: StateView<any> = {
    _read: core.read,
    [stateViewBrand]: true,
    _map(toNew) {
      return mapStateView(mappedView, toNew)
    },
  }
  Object.defineProperty(mappedView, stateQueue, { value: core.queue })
  return mappedView
}

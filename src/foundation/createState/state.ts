/**
 * State 领域。
 *
 * 本文件定义可写 State，负责节点创建、识别与公共同步交付。
 * 公开读取遵循 equals 与 loadingValue，严格工作推进和来源观察交给核心。
 */
import { callableObjectSymbol, hasProperty, isTrue } from '@edsolater/fnkit'
import {
  createMemo,
  getObserver,
  getOwner,
  NotReadyError,
  runWithOwner,
  untrack,
  type Accessor,
  type MemoOptions,
  type SignalOptions,
} from 'solid-js'
import type { Source } from './source'
import type { val, Val } from './read'
import { stateSourceAccessor, type StateSourceAccess } from './state-source'
import { createStateCore } from './state-core'
import {
  captureQueue,
  isFixedRead,
  isSourceRead,
  stateQueue,
} from './state-consumption'
import type { StateWork } from './state-queue'
import { slice } from './async/slice'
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
export type StateOptions<T> = Pick<
  MemoOptions<T>,
  'name' | 'equals' | 'loadingValue' | 'unobserved'
> &
  Pick<SignalOptions<T>, 'ownedWrite'>

export const stateBrand = Symbol('State')

/**
 * 持续响应的值节点，同时支持同步读取与 Promise 切片。
 *
 * TODO：补齐以本 State 为主语的 subscribe 方法，直接复用 FNKit 的
 * Subscribable／createSubscribable 订阅能力，不另建订阅机制。
 * 目前 createEffect(node, callback) 已能表达持续观察；subscribe 与它的侧重不同，
 * 前者表达“订阅这个节点”，后者表达“执行这个副作用”。本次仅记录，尚未实现。
 * slice 等待当前切片已提交的工作全部完成；后续新更新由订阅或 createEffect 观察。
 */
export interface State<T = any> extends PromiseLike<T> {
  /** @deprecated 内部读取入口。业务使用 {@link val} 读取。 */
  _read(): T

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
 * 判断一个值是否是我们创造的 state。
 */
export function isState(value: unknown): value is State {
  return hasProperty(value, stateBrand, isTrue)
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
  const node = stateFromCore(
    createStateCore(initialValue, options, options.map),
    options,
  )
  if (options.plugin?.length) installStatePlugins(node, options.plugin)
  return node
}

/**
 * 组合公开读取与 Options；严格工作仍由已有 queue.finish 推进。
 * 节点只持公开 Memo 和创建作用域，不复制工作结果或管理来源观察。
 */
function stateFromCore(
  core: ReturnType<typeof createStateCore>,
  options: StateOptions<unknown>,
): State {
  const owner = getOwner()
  const queue = core.queue
  let delivered: Accessor<unknown> | undefined

  /**
   * 交付当前已完成值并参与 Solid 消费生命周期。
   * 遇到等待可展示已完成前缀，业务错误正常传播；固定片段里的显式业务读取仍保持同步语义。
   */
  function read() {
    const observer = getObserver()
    if (isFixedRead() || isSourceRead(observer)) return value()
    if (
      !observer &&
      typeof options.equals !== 'function' &&
      !('loadingValue' in options)
    )
      return value()
    delivered ??= runWithOwner(owner, () =>
      createMemo(value, { ...options, unobserved: undefined, lazy: true }),
    )
    try {
      const result = delivered()
      if (observer) queue.observe()
      return result
    } catch (error) {
      return completedOrThrow(error, untrack(queue))
    }
  }

  /**
   * 同步与自动消费者共用推进链；空待办直接交付 value，成功步骤不重放。
   * 当前部分值只表示同步能完成的进度，不表示整份工作结束。
   */
  function value() {
    const current = captureQueue(queue, queue.first)
    try {
      return queue.finish(current)
    } catch (error) {
      return completedOrThrow(error, current)
    }
  }

  /**
   * 普通等待交付合法完成前缀，loadingValue 留给原生 Memo。
   * 固定片段内显式读取仍交付同步前缀，业务错误继续抛出。
   */
  function completedOrThrow(error: unknown, work: StateWork) {
    if (
      error instanceof NotReadyError &&
      work.hasValue &&
      (isFixedRead() || !('loadingValue' in options))
    )
      return work.value
    throw error
  }

  const thisState: State & StateSourceAccess = Object.assign(read, {
    _read: read,
    [stateSourceAccessor]: core.source,
    [callableObjectSymbol]: true,
    [stateBrand]: true,
    then(onfulfilled, onrejected) {
      return slice(thisState).then(onfulfilled, onrejected)
    },
    set(newValue) {
      core.write(newValue)
      return thisState
    },
  } satisfies Pick<State, keyof State> & StateSourceAccess)
  Object.defineProperty(thisState, stateQueue, { value: core.queue })

  return thisState
}

/**
 * State 领域。
 *
 * 本文件定义可写 State，并负责创建与识别 State。
 * State 建立在 StateView 之上，但不负责 Source 的统一转换。
 */
import { callableObjectSymbol, hasProperty, isTrue } from '@edsolater/fnkit'
import { createMemo, createSignal, untrack } from 'solid-js'
import { stateViewBrand, type StateView } from './state-view'
import { isPromiseLike } from './promise-like'
import { val, type Val } from './read'
import { stateSourceAccessor, type StateSourceAccess } from './state-source'
import {
  createAsyncSignal,
  type AsyncSignalOptions,
  type StateSource,
  type StateUpdate,
} from './createAsyncSignal'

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

/** 每个插件用当前 State 安装独立能力。 */
export interface StatePluginContext<T> {
  /** 插件所属的可读写 State。 */
  state: State<T>

  /**
   * 用生效值的前后两项累积响应式结果，首次生效只建立起点。
   * reduce 是纯计算，返回下一份累积结果。读取结果会跟随 State 的生效时序。
   */
  trackChanges<R>(
    initial: R,
    reduce: (previous: T, current: T, result: R) => R,
  ): () => R
}

/** 配置会创建新插件，执行会交付要安装到原 State 的成员。 */
export interface StatePlugin<
  T,
  Extension extends object = object,
  Controller extends object = object,
  Config extends object = object,
> {
  withConfig: (overrides?: Partial<Config>) => StatePlugin<T, Extension, Controller, Config>
  controller: Controller
  get plugin(): this
  exec: (context: StatePluginContext<T>) => Extension
}

type StatePluginExec = (context: StatePluginContext<any>, config: any) => object

type StatePluginDefinition<Config, Exec, Controller> = {
  defaults: Config
  controller: (config: NoInfer<Config>) => Controller
  exec: Exec
}

type BoundStatePluginExec<Exec extends StatePluginExec> =
  Parameters<Exec>['length'] extends 1
    ? Exec
    : Exec extends <T>(context: StatePluginContext<T>, config: never) => object
      ? <T>(context: StatePluginContext<T>) => ReturnType<Exec>
      : (context: Parameters<Exec>[0]) => ReturnType<Exec>

type DefinedStatePlugin<Config, Exec extends StatePluginExec, Controller> = {
  withConfig: (overrides?: Partial<Config>) => DefinedStatePlugin<Config, Exec, Controller>
  controller: Controller
  get plugin(): DefinedStatePlugin<Config, Exec, Controller>
  exec: BoundStatePluginExec<Exec>
}

/**
 * 用默认配置创建可直接安装的插件。withConfig 合并当前配置并创建新插件和 controller；
 * 宿主调用 exec 时，才会为该 State 创建附加成员。
 * 未指定 State 值类型时，exec 必须适用于各类 State；只接受某种值的插件应声明对应的 StatePluginContext。
 */
export function defineStatePlugin<
  Config extends object,
  Exec extends <T>(context: StatePluginContext<T>, config: NoInfer<Config>) => object,
  Controller extends object,
>(definition: StatePluginDefinition<Config, Exec, Controller>): DefinedStatePlugin<Config, Exec, Controller>
export function defineStatePlugin<
  Config extends object,
  Exec extends (context: StatePluginContext<any>, config: NoInfer<Config>) => object,
  Controller extends object,
>(definition: StatePluginDefinition<Config, Exec, Controller>): DefinedStatePlugin<Config, Exec, Controller>
export function defineStatePlugin<
  Config extends object,
  Exec extends StatePluginExec,
  Controller extends object,
>({ defaults, controller, exec }: StatePluginDefinition<Config, Exec, Controller>): DefinedStatePlugin<Config, Exec, Controller> {
  /**
   * 为当前配置创建独立插件，后续配置以这份配置为起点。
   */
  function configure(config: Config): DefinedStatePlugin<Config, Exec, Controller> {
    const plugin: DefinedStatePlugin<Config, Exec, Controller> = {
      withConfig: overrides => configure({ ...config, ...overrides }),
      controller: controller(config),
      exec: ((context: Parameters<Exec>[0]) => exec(context, config)) as BoundStatePluginExec<Exec>,
      get plugin() {
        return plugin
      },
    }
    return plugin
  }

  return configure({ ...defaults })
}

declare const statePluginMembers: unique symbol

/** 仅用于表示附加成员的类型依赖 State 的值类型。 */
export interface StatePluginMemberTypes {
  value: unknown
  members: object
}

/** 泛型插件可声明成员怎样随 State 值类型变化，普通插件直接使用 exec 返回类型。 */
export interface StatePluginWithMemberTypes<Types extends StatePluginMemberTypes> {
  [statePluginMembers]?: Types
}

type StatePluginMembers<Value, Plugin extends StatePlugin<Value>> =
  Plugin extends StatePluginWithMemberTypes<infer Types>
    ? (Types & { value: Value })['members']
    : ReturnType<Plugin['exec']>

/** 逐项累积确定会安装的插件。单个位置里的候选仍然是联合类型。 */
type InstalledPluginMembers<Value, Plugins extends StatePlugin<Value>[]> =
  Plugins extends [
    infer First extends StatePlugin<Value>,
    ...infer Rest extends StatePlugin<Value>[],
  ]
    ? StatePluginMembers<Value, First> & InstalledPluginMembers<Value, Rest>
    : unknown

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
 * 相对更新基于已有当前值，已有 Promise 由基础层接续；计算来源尚无初值时不预存更新命令。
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
export function createState<T, const Plugins extends StatePlugin<NoInfer<Val<T>>>[]>(
  initialValue: StateSource<T>,
  options: AsyncSignalOptions<Val<T>> & {
    plugin: Plugins
  },
): State<Val<T>> & InstalledPluginMembers<Val<T>, Plugins>
export function createState<T>(
  initialValue: StateSource<T>,
  options?: AsyncSignalOptions<Val<T>> & { plugin?: never },
): State<Val<T>>
export function createState(
  initialValue?: any,
  options?: AsyncSignalOptions<any> & { plugin?: StatePlugin<any>[] },
): State<any> {
  const { plugin, ...signalOptions } = options ?? {}
  const [solidjsAccessor, solidjsSetSignal, sourceAccessor] = createAsyncSignal(
    initialValue,
    signalOptions,
  )

  const thisState: State & StateSourceAccess = Object.assign(solidjsAccessor, {
    _read: solidjsAccessor,
    [stateSourceAccessor]: sourceAccessor,
    [callableObjectSymbol]: true,
    [stateViewBrand]: true,
    [stateBrand]: true,
    set(newValue) {
      solidjsSetSignal(newValue)
      return thisState
    },
    _map(toNew) {
      return mapStateView(thisState, toNew)
    },
  } satisfies Pick<State, keyof State> & StateSourceAccess)

  if (plugin?.length) {
    const context: StatePluginContext<any> = {
      state: thisState,
      trackChanges: (initial, reduce) => trackStateChanges(solidjsAccessor, initial, reduce),
    }
    for (const statePlugin of plugin) {
      Object.defineProperties(thisState, Object.getOwnPropertyDescriptors(statePlugin.exec(context)))
    }
  }
  return thisState
}

/**
 * 用已通过 State 相等判断的值计算插件结果，和当前 State 一起由 Solid 提交。
 * 每次计算返回完整快照，读取中断或仍在等待时保留上次结果。
 */
function trackStateChanges<T, R>(
  read: () => T,
  initial: R,
  reduce: (previous: T, current: T, result: R) => R,
): () => R {
  // 可写计算的读取端在暂时无人读取时仍跟随来源，作用域销毁时由 Solid 释放。
  const [changes] = createSignal<[current: T, result: R] | undefined>(
    previous => {
      const current = read()
      const result = previous ? untrack(() => reduce(previous[0], current, previous[1])) : initial
      return [current, result]
    },
    { loadingValue: undefined },
  )
  return () => {
    const frame = changes()
    return frame ? frame[1] : initial
  }
}

/**
 * 创建缓存当前映射结果的 StateView，映射返回的 StateView 会继续跟随其当前值。
 * 派生视图属于创建时的响应式作用域，作用域释放后停止跟随依赖。
 */
export function mapStateView<T, U>(
  view: StateView<T>,
  mapper: (value: T) => U,
): StateView<Val<U>> {
  // 生产层缓存映射结果和 Promise 身份，等待重试不重新调用 mapper 创建 Promise。
  const mapped = createMemo<U>(() => {
    const result = mapper(view._read())
    return isPromiseLike(result) ? Promise.resolve(result) : result
  })
  // 结果层递归读取 Source，并按完成值去重；同值来源切换不重复通知下游。
  const read = createMemo(() => val(mapped()))
  const mappedView: StateView<any> = {
    _read: read,
    [stateViewBrand]: true,
    _map(toNew) {
      return mapStateView(mappedView, toNew)
    },
  }
  return mappedView
}

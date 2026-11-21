import { createSignal, untrack } from 'solid-js'
import type { State } from '../state'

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
export type InstalledPluginMembers<Value, Plugins extends StatePlugin<Value>[]> =
  Plugins extends [
    infer First extends StatePlugin<Value>,
    ...infer Rest extends StatePlugin<Value>[],
  ]
    ? StatePluginMembers<Value, First> & InstalledPluginMembers<Value, Rest>
    : unknown

/** 把插件成员安装到原 State，保留成员的属性描述符。 */
export function installStatePlugins<T>(state: State<T>, plugins: StatePlugin<T>[]): void {
  const context: StatePluginContext<T> = {
    state,
    trackChanges: (initial, reduce) => trackStateChanges(state, initial, reduce),
  }
  for (const plugin of plugins) {
    Object.defineProperties(state, Object.getOwnPropertyDescriptors(plugin.exec(context)))
  }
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

/**
 * State 插件的定义与安装。
 *
 * 配置插件并为 State 安装附加能力。
 */
import { createSignal, untrack } from 'solid-js'
import type { State } from '../state-proxy'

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
  /**
   * 从当前配置派生新插件的入口，未覆盖的项沿用当前值。
   */
  withConfig: (overrides?: Partial<Config>) => StatePlugin<T, Extension, Controller, Config>

  /** 由当前配置生成的插件控制接口。 */
  controller: Controller

  /**
   * 当前已经配置完成、可直接安装的插件。
   */
  get plugin(): this

  /**
   * 接收宿主上下文并生成该实例的附加成员。
   */
  exec: (context: StatePluginContext<T>) => Extension
}

/** 尚未绑定配置的插件执行函数，用于约束插件定义。 */
type StatePluginExec = (context: StatePluginContext<any>, config: any) => object

/** 创建可安装插件所需的默认配置、控制接口工厂和安装逻辑。 */
type StatePluginDefinition<Config, Exec, Controller> = {
  /** 首次建立插件所用的配置。 */
  defaults: Config

  /**
   * 根据每次派生后的完整配置生成控制接口。
   */
  controller: (config: NoInfer<Config>) => Controller

  /** 生成附加成员的原始安装逻辑，配置由插件工厂提供。 */
  exec: Exec
}

/** 配置已绑定后暴露给宿主的执行签名，保留无配置函数和泛型宿主的契约。 */
type BoundStatePluginExec<Exec extends StatePluginExec> =
  Parameters<Exec>['length'] extends 1
    ? Exec
    : Exec extends <T>(context: StatePluginContext<T>, config: never) => object
      ? <T>(context: StatePluginContext<T>) => ReturnType<Exec>
      : (context: Parameters<Exec>[0]) => ReturnType<Exec>

/** 工厂交付的插件，保留具体配置、控制接口与安装成员的类型关系。 */
type DefinedStatePlugin<Config, Exec extends StatePluginExec, Controller> = {
  /**
   * 以本插件为起点派生下一份完整配置。
   */
  withConfig: (overrides?: Partial<Config>) => DefinedStatePlugin<Config, Exec, Controller>

  /** 当前配置对应的控制接口。 */
  controller: Controller

  /**
   * 已经配置完成的插件本身。
   */
  get plugin(): DefinedStatePlugin<Config, Exec, Controller>

  /**
   * 宿主安装时调用的执行入口，配置已绑定。
   */
  exec: BoundStatePluginExec<Exec>
}

/**
 * 定义可配置的 State 插件，exec 为每个实例提供附加成员。
 * withConfig 创建独立配置；专用值类型由 StatePluginContext 声明。
 */
export function defineStatePlugin<
  Config extends object,
  Exec extends <T>(context: StatePluginContext<T>, config: NoInfer<Config>) => object,
  Controller extends object,
>(definition: StatePluginDefinition<Config, Exec, Controller>): DefinedStatePlugin<Config, Exec, Controller>

/**
 * 创建只接受特定 State 值类型的插件，宿主类型由 exec 的上下文声明决定。
 */
export function defineStatePlugin<
  Config extends object,
  Exec extends (context: StatePluginContext<any>, config: NoInfer<Config>) => object,
  Controller extends object,
>(definition: StatePluginDefinition<Config, Exec, Controller>): DefinedStatePlugin<Config, Exec, Controller>

/**
 * 用默认配置创建初始插件，并为后续派生保留定义中的工厂和执行逻辑。
 */
export function defineStatePlugin<
  Config extends object,
  Exec extends StatePluginExec,
  Controller extends object,
>({ defaults, controller, exec }: StatePluginDefinition<Config, Exec, Controller>): DefinedStatePlugin<Config, Exec, Controller> {
  /**
   * 为当前配置创建独立插件，后续配置以这份配置为起点。
   */
  function configure(config: Config): DefinedStatePlugin<Config, Exec, Controller> {
    /** 当前配置对应的插件，派生和安装都以同一份配置为准。 */
    const plugin: DefinedStatePlugin<Config, Exec, Controller> = {
      /**
       * 合并现有配置和本次覆盖项，返回新的可安装插件。
       */
      withConfig: overrides => configure({ ...config, ...overrides }),

      /**
       * 为当前配置生成的控制接口。
       */
      controller: controller(config),

      /**
       * 执行时同时提供宿主上下文和当前配置，返回要安装的成员。
       */
      exec: ((context: Parameters<Exec>[0]) => exec(context, config)) as BoundStatePluginExec<Exec>,

      /**
       * 取得当前插件本身，供宿主直接安装。
       */
      get plugin() {
        return plugin
      },
    }

    return plugin
  }

  return configure({ ...defaults })
}

/** 插件附加成员的纯类型标记，关联宿主值类型与成员类型。 */
declare const statePluginMembers: unique symbol

/** 仅用于表示附加成员的类型依赖 State 的值类型。 */
export interface StatePluginMemberTypes {
  /** 宿主 State 的完成值类型。 */
  value: unknown

  /** 该完成值类型对应的附加成员。 */
  members: object
}

/** 泛型插件可声明成员怎样随 State 值类型变化，普通插件直接使用 exec 返回类型。 */
export interface StatePluginWithMemberTypes<Types extends StatePluginMemberTypes> {
  /** 附加成员与宿主值的类型关系，供安装时推断。 */
  [statePluginMembers]?: Types
}

/** 解析一个插件在给定宿主值类型下安装的成员。 */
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

/** 注册完成值的变更监听，接收变化前后的值。 */
type ObserveValueChanges<T> = (listener: (previous: T, current: T) => void) => void

/**
 * 把插件生成的成员安装到原 State，保留成员的访问器等属性描述符。
 * 显式提供值变化监听时，历史直接接收变化结果，安装插件不会读取待办值。
 */
export function installStatePlugins<T>(
  state: State<T>,
  plugins: StatePlugin<T>[],
  observeValueChanges?: ObserveValueChanges<T>,
): void {
  /** 本次安装共用的宿主上下文，插件通过它读取宿主和累积生效值。 */
  const context: StatePluginContext<T> = {
    /**
     * 本次安装涉及的宿主 State。
     */
    state,

    /**
     * 读取该宿主的生效值并累积插件结果。
     */
    trackChanges: observeValueChanges
      ? (initial, reduce) => accumulateValueChanges(observeValueChanges, initial, reduce)
      : (initial, reduce) => trackStateChanges(state.accessor, initial, reduce),
  }

  /** plugin 是当前要执行并安装到宿主的插件。 */
  for (const plugin of plugins) {
    // 扩展须可配置，不能返回冻结或密封的成员表。覆盖实例自有成员后再删除也不会恢复原值。
    Object.defineProperties(state, Object.getOwnPropertyDescriptors(plugin.exec(context)))
  }
}

/**
 * 累积宿主变化前后的值。读取结果时跟踪值变化。
 */
function accumulateValueChanges<T, R>(
  observeValueChanges: ObserveValueChanges<T>,
  initial: R,
  reduce: (previous: T, current: T, result: R) => R,
): () => R {
  /** 每次值变化归约后的结果，供同步读取。 */
  let result = initial

  /** 值变化的响应式通知，读取端与结果保存在同一插件实例中。 */
  const [readValueChanges, notifyValueChange] = createSignal(0, {
    equals: false,
    ownedWrite: true,
  })

  observeValueChanges((previous, current) => {
    result = untrack(() => reduce(previous, current, result))
    notifyValueChange(0)
  })
  return () => {
    readValueChanges()
    return result
  }
}

/**
 * 用已通过 State 相等判断的值计算插件结果，和当前 State 一起由 Solid 更新。
 * 每次计算返回完整快照，读取中断或仍在等待时保留上次结果。
 */
function trackStateChanges<T, R>(
  read: () => T,
  initial: R,
  reduce: (previous: T, current: T, result: R) => R,
): () => R {
  /** 生效值与插件累积结果的快照读取端，等待首次结果时为空。 */
  const [changes] = createSignal<[current: T, result: R] | undefined>(
    previous => {
      /** 这一轮已经生效的 State 值，作为下一轮比较的起点。 */
      const current = read()

      /** 插件本轮累积结果。首次读取使用起始值，其后根据前后两值归约。 */
      const result = previous ? untrack(() => reduce(previous[0], current, previous[1])) : initial

      return [current, result]
    },
    { loadingValue: undefined },
  )

  return () => {
    /** 最近成功交付的快照，首份结果未就绪时使用起始值。 */
    const frame = changes()

    return frame ? frame[1] : initial
  }
}

/**
 * State 插件的定义与安装。
 *
 * 配置插件并为 State 安装附加能力。
 */
import { createSignal, untrack } from 'solid-js'
import type { State } from '../tools/state'

/** 每个插件用当前 State 安装独立能力。 */
export interface StatePluginContext<T> {
  /** 插件所属的可读写 State。 */
  state: State<T>

  /**
   * 跟踪完成值的变化。
   * 每次变化都用旧值、新值和上次结果调用 reduce。reduce 只计算新结果。
   * @param initial - 首次变化前的结果
   * @param reduce - 用旧值、新值和上次结果计算下一次结果
   * @returns 读取最新累计结果的函数
   */
  trackChanges<R>(
    initial: R,
    reduce: (previous: T, current: T, result: R) => R,
  ): () => R
}

/** 配置后得到新插件，执行后得到要装到原 State 上的成员。 */
export interface StatePlugin<
  T,
  Extension extends object = object,
  Controller extends object = object,
  Config extends object = object,
> {
  /**
   * 从当前配置派生新插件的入口，未覆盖的项沿用当前值。
   * @param overrides - 要替换的配置项
   * @returns 采用新配置的插件
   */
  withConfig: (overrides?: Partial<Config>) => StatePlugin<T, Extension, Controller, Config>

  /** 由当前配置生成的插件控制接口。 */
  controller: Controller

  /**
   * 取得当前插件。
   * @returns 已配置好、可直接安装的插件本身
   */
  get plugin(): this

  /**
   * 接收宿主上下文并生成该实例的附加成员。
   * @param context - 当前 State 提供的能力
   * @returns 要装到实例上的成员
   */
  exec: (context: StatePluginContext<T>) => Extension
}

/**
 * 尚未绑定配置的插件执行函数，用于约束插件定义。
 * @param context - 宿主 State 的能力
 * @param config - 本次安装的配置
 * @returns 插件提供的实例成员
 */
type StatePluginExec = (context: StatePluginContext<any>, config: any) => object

/** 创建可安装插件所需的默认配置、控制接口工厂和安装逻辑。 */
type StatePluginDefinition<Config, Exec, Controller> = {
  /** 首次建立插件所用的配置。 */
  defaults: Config

  /**
   * 根据每次派生后的完整配置生成控制接口。
   * @param config - 合并后的完整配置
   * @returns 该配置对应的控制接口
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

/** 工厂创建的插件，保留配置、控制接口和新增成员之间的类型关系。 */
type DefinedStatePlugin<Config, Exec extends StatePluginExec, Controller> = {
  /**
   * 以本插件为起点派生下一份完整配置。
   * @param overrides - 要替换的配置项
   * @returns 采用新配置的插件
   */
  withConfig: (overrides?: Partial<Config>) => DefinedStatePlugin<Config, Exec, Controller>

  /** 当前配置对应的控制接口。 */
  controller: Controller

  /**
   * 取得当前插件。
   * @returns 已配置好、可直接安装的插件本身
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
 * @param definition - 插件的默认配置、控制接口和安装逻辑
 * @returns 可继续配置或直接安装的插件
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

// 按默认配置创建插件。用 withConfig 改配置时，原插件保持不变
export function defineStatePlugin<
  Config extends object,
  Exec extends StatePluginExec,
  Controller extends object,
>({ defaults, controller, exec }: StatePluginDefinition<Config, Exec, Controller>): DefinedStatePlugin<Config, Exec, Controller> {
  /**
   * 为当前配置创建独立插件，后续配置以这份配置为起点。
   * @param config - 当前派生版本的完整配置
   * @returns 拥有独立控制器的插件
   * @example
   * configure(config) // 得到使用本次配置的插件
   */
  function configure(config: Config): DefinedStatePlugin<Config, Exec, Controller> {
    /** 当前配置对应的插件，派生和安装都以同一份配置为准。 */
    const plugin: DefinedStatePlugin<Config, Exec, Controller> = {
      // 只覆盖指定选项，生成新插件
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
       * 取得可直接安装的插件。
       * @returns 当前插件本身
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

/**
 * 注册完成值的变更监听，接收变化前后的值。
 * @param listener - 按顺序接收旧值和新值
 */
type ObserveValueChanges<T> = (listener: (previous: T, current: T) => void) => void

/**
 * 按顺序把插件成员装到原 State 上，保留 getter、setter 等属性描述符。
 * 传入变化监听时，记录历史无需提前读取待处理的值。
 * @param state - 把成员装到这个 State 上
 * @param plugins - 按传入顺序安装
 * @param observeValueChanges - 订阅值变化（省略时跟踪 state.accessor）
 * @example
 * const count = createState(2)
 * installStatePlugins(count, [stateHistoryStack])
 * Object.hasOwn(count, 'prev') // true，成员装在原节点上
 */
export function installStatePlugins<T>(
  state: State<T>,
  plugins: StatePlugin<T>[],
  observeValueChanges?: ObserveValueChanges<T>,
): void {
  /** 本次安装共用的上下文，插件用它读取 State、跟踪值的变化。 */
  const context: StatePluginContext<T> = {
    /**
     * 本次安装涉及的宿主 State。
     */
    state,

    /**
     * 跟踪这个 State 的变化，逐次更新累计结果。
     */
    trackChanges: observeValueChanges
      ? (initial, reduce) => accumulateValueChanges(observeValueChanges, initial, reduce)
      : (initial, reduce) => trackStateChanges(state.accessor, initial, reduce),
  }

  for (const plugin of plugins) {
    // 扩展须可配置，不能返回冻结或密封的成员表。覆盖实例自有成员后再删除也不会恢复原值。
    Object.defineProperties(state, Object.getOwnPropertyDescriptors(plugin.exec(context)))
  }
}

/**
 * 每次值变化时更新累计结果，读取时跟踪后续变化。
 * @param observeValueChanges - 注册监听，变化时依次传入旧值和新值
 * @param initial - 首次变化前的结果
 * @param reduce - 用旧值、新值和上次结果算出新结果
 * @returns 读取当前累计结果的函数
 * @example
 * // observePrice 在价格变化时通知，传入变化前后的价格
 * const changes = accumulateValueChanges(observePrice, 0, (_, __, count) => count + 1)
 * changes() // 初始为 0，每收到一次通知就加 1
 */
function accumulateValueChanges<T, R>(
  observeValueChanges: ObserveValueChanges<T>,
  initial: R,
  reduce: (previous: T, current: T, result: R) => R,
): () => R {
  /** 当前累计结果。 */
  let result = initial

  /** 值变化的响应式通知，读取端与结果保存在同一插件实例中。 */
  const [readValueChanges, notifyValueChange] = createSignal(0, {
    equals: false,
    ownedWrite: true,
  })

  // 累计值变化，避免把计算过程中的读取记为依赖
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
 * 跟踪宿主的值。第一次读取建立起点，之后每次变化都用前后值更新结果。
 * @param read - 读取宿主的当前值
 * @param initial - 首次变化前的结果
 * @param reduce - 用旧值、新值和上次结果算出新结果
 * @returns 读取最近一次结果的函数，首次值就绪前返回 initial
 * @example
 * const count = createState(2)
 * const previous = trackStateChanges(count.accessor, 0, before => before)
 * previous() // 0
 * count.set(5)
 * flush()
 * previous() // 2
 */
function trackStateChanges<T, R>(
  read: () => T,
  initial: R,
  reduce: (previous: T, current: T, result: R) => R,
): () => R {
  /** 快照读取函数。快照里有当前值和累计结果，首次算完前为空。 */
  const [changes] = createSignal<[current: T, result: R] | undefined>(
    // 比较前后两次的完成值并更新插件结果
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
    /** 最近一次的快照（还没有时用初始值）。 */
    const frame = changes()

    return frame ? frame[1] : initial
  }
}

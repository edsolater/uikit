import type { InstalledPluginMembers, StatePlugin } from '../plugins/state-plugin'
import type { Val } from '../read'
import type { Source } from '../source'
import { State, type StateOptions } from '../state'

/** createState 的读取阶段输入，可直接提供值或计算结果的来源。 */
type StateInput<T> = Source<T> | (() => Source<T>)

/** 构造计算实际提交的值，显式 State 元组按原顺序读取。 */
type ComputeValue<C> = C extends () => infer Result
  ? Val<Result>
  : C extends ArrayLike<State>
    ? { -readonly [K in keyof C]: Val<C[K]> }
    : Val<C>

/** 计算直接交付 Promise 时，首次完成前可读取占位的 undefined。 */
type ComputePendingValue<C> = C extends () => infer Result
  ? ComputePendingValue<Result>
  : C extends State
    ? never
    : C extends PromiseLike<unknown>
      ? undefined
      : never

/** 本实例读取时可以交付的构造值、待完成占位和读取阶段结果。 */
type StateValue<C, T> = ComputeValue<C> | ComputePendingValue<C> | Val<T>

/** 带构造计算的创建选项。插件成员依照初值与后续值类型推导。 */
type ComputedStateOptions<
  C,
  T,
  Plugins extends StatePlugin<T>[],
> = StateOptions<T> & {
  /** 构造时只解析一次的值、异步来源、State 或计算函数。 */
  compute: C

  /** 在同一实例上安装的插件。 */
  plugin?: Plugins
}

/**
 * 先取得构造值，再在读取时执行接收当前值的函数。
 */
export function createState<
  const C,
  T,
  const Plugins extends StatePlugin<NoInfer<StateValue<C, T>>>[] = [],
>(
  sideEffect: (previous: ComputeValue<C> | ComputePendingValue<C>) => T,
  options: ComputedStateOptions<C, StateValue<C, T>, Plugins>,
): State<StateValue<C, T>> & InstalledPluginMembers<StateValue<C, T>, Plugins>

/**
 * 先取得构造值，再在读取时交付直接提供的值或上游状态。
 */
export function createState<
  const C,
  T = undefined,
  const Plugins extends StatePlugin<NoInfer<StateValue<C, Exclude<T, undefined>>>>[] = [],
>(
  sideEffect: T,
  options: ComputedStateOptions<C, StateValue<C, Exclude<T, undefined>>, Plugins>,
): State<StateValue<C, Exclude<T, undefined>>> &
  InstalledPluginMembers<StateValue<C, Exclude<T, undefined>>, Plugins>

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
 * @see [State 插件目录](../plugins/README.md)
 */
export function createState<T = unknown>(): State<Val<T> | undefined>

/**
 * 从已有 State 创建映射节点。map 在 untrack 中执行，返回来源仍持续跟随更新。
 */
export function createState<T, U>(
  initialInput: State<T>,
  options: StateOptions<Val<U>> & {
    /**
     * 将上游 State 的完成值转换为新实例的输入。
     */
    map: (value: T) => U

    /** 此重载仅创建映射节点，插件安装由插件重载处理。 */
    plugin?: never
  },
): State<Val<U>>

/**
 * 创建 State 并安装插件，返回包含各插件成员的同一实例。
 */
export function createState<
  T,
  const Plugins extends StatePlugin<NoInfer<Val<T>>>[],
>(
  initialInput: StateInput<T>,
  options: StateOptions<Val<T>> & {
    /** 安装到新实例上的插件，返回类型保留这些插件提供的成员。 */
    plugin: Plugins
  },
): State<Val<T>> & InstalledPluginMembers<Val<T>, Plugins>

/**
 * 从初始输入及可选配置创建可写 State。
 */
export function createState<T>(
  initialInput: StateInput<T>,
  options?: StateOptions<Val<T>> & {
    /** 此重载返回基础 State。安装插件时使用插件重载。 */
    plugin?: never
  },
): State<Val<T>>

/**
 * 根据初始输入构建实例，并在返回前安装选定的插件。
 */
export function createState(
  sideEffect?: any,
  options: Omit<ConstructorParameters<typeof State>[0], 'sideEffect'> = {},
): State<any> {
  return new State({ ...options, sideEffect })
}

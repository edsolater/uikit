/**
 * 创建独立可写的 State，处理初始化、来源跟随和插件安装。
 */
import { installStatePlugins, type InstalledPluginMembers, type StatePlugin } from '../plugins/state-plugin'
import type { Val } from './val'
import type { Source } from '../source'
import { StateCore, isState, type StateSolidjsOptions } from '../core'
import { isFunction, isObjectLiteral } from '@edsolater/fnkit'
import { NotReadyError, resolve } from 'solid-js'
import { isPromiseLike, readPromise } from '../promise-like'
import { untrackStateReads } from '../auto-track-runner'
import { exposeState, type State } from './state'

/**
 * 取一次初始值。遇到 State 就固定这次读取，之后的写入不影响结果。
 * @param input - 提供初始值
 * @returns 初始值（还没就绪时返回 Promise）
 */
function readInitialValue(input: unknown): unknown {
  if (!isState(input)) return isPromiseLike(input) ? Promise.resolve(input) : input
  /** 同步读取与异步续接共用的读端。 */
  const selected = input._getCompletionReader()
  try {
    return selected()
  } catch (error) {
    if (!(error instanceof NotReadyError)) throw error
    return resolve(selected)
  }
}

/**
 * 计算一次初始值。传入 State 数组时按顺序取值。
 * @param input - 提供初始值或计算方式（可传一组 State）
 * @returns 单项结果或按原顺序排列的值，含异步项时返回 Promise
 */
function computeOnce(input: unknown): unknown {
  if (!isState(input) && isFunction(input)) return readInitialValue(input())
  if (!Array.isArray(input) || !input.every(isState)) return readInitialValue(input)

  /** 按原顺序排列的初始值。 */
  const values = input.map(readInitialValue)
  return values.some(isPromiseLike) ? Promise.all(values) : values
}

/** 构造取值的简写，字段存在时按 compute、onInit、initialValue、default 选择。 */
type InitializationOptions = {
  /** 普通默认值，函数在这里也作为数据保留。 */
  default?: unknown
  /** 明确的初始值，函数在这里也作为数据保留。 */
  initialValue?: unknown
  /**
   * 创建初始值。
   * @returns 首次计算前使用的值
   */
  onInit?: () => unknown
  /** State 或 State 元组作为持续输入，其他值或函数在构造时求值一次。 */
  compute?: unknown
}

/** 构造别名必须实际提供至少一个字段，空对象仍是 sideEffect 数据。 */
type RequiredInitializationOption = {
  [K in keyof InitializationOptions]-?: Record<K, unknown>
}[keyof InitializationOptions]

/** 按原下标取得 State 数组的完成类型，额外对象字段不进入值列表。 */
type StateTupleValues<T extends readonly StateCore[], Values extends unknown[] = []> = number extends T['length']
  ? Array<Val<T[number]>>
  : Values['length'] extends T['length']
    ? Values
    : StateTupleValues<T, [...Values, Val<T[Values['length']]>]>

/** 为直接传入的 State 列表保留下标，其余 compute 按可写值推断。 */
type PositionalCompute<C> = C | (C & readonly [StateCore?, ...StateCore[]])

/** 直接 State 数组保留位置，其余直接来源使用普通完成值类型。 */
type DirectSourceValue<T> = T extends readonly StateCore[] ? StateTupleValues<T> : Val<T>

/** 等来源就绪时可以先读初始值。直接传普通值会立即覆盖初始值。 */
type PositionalValue<C, S> = S extends StateCore | PromiseLike<unknown> | readonly StateCore[]
  ? ComputeValue<C> | DirectSourceValue<S>
  : Val<S>

/** 初始化结果的类型。initialValue 和 default 里的函数仍是函数。 */
type InitializationValue<O> = O extends { compute: infer C }
  ? ComputeValue<C>
  : O extends {
    /**
     * 推断初始化函数提供的值。
     * @param args - 用于匹配函数签名，不实际传参
     * @returns 推断出的初始化结果
     */
    onInit: (...args: never[]) => infer C
  }
    ? Val<C>
    : O extends { initialValue: infer C }
      ? Val<C>
      : O extends { default: infer C }
        ? Val<C>
        : never

/** 第二或第三个参数可用的配置项。 */
type CreateStateOptions<T = any, Plugins extends StatePlugin<T>[] = StatePlugin<T>[]> = StateSolidjsOptions<T> &
  InitializationOptions & {
    /** 安装到同一实例的插件。 */
    plugin?: Plugins
  }

/** 参数识别只使用这些公开字段，Core 的内部回调不参与识别。 */
const optionKeys = ['name', 'equals', 'ownedWrite', 'plugin', 'default', 'initialValue', 'onInit', 'compute'] as const

/** 两项调用中的 options 必须具有可识别字段，类型与运行时采用同一边界。 */
type RecognizableOptions<O> = O &
  {
    [K in keyof O & (typeof optionKeys)[number]]: Record<K, unknown>
  }[keyof O & (typeof optionKeys)[number]]

/**
 * 区分 createState 的第二个参数是选项还是输入值。
 * @param value - 第二个实参
 * @returns 普通对象带有公开选项字段时为 true，异步来源仍按值处理
 */
function isCreateStateOptions(value: unknown): value is CreateStateOptions {
  return isObjectLiteral(value) && !isPromiseLike(value) && optionKeys.some(key => key in value)
}

/**
 * 选择初始化方式。字段即使是 undefined 也算已指定。
 * @param options - 按 compute、onInit、initialValue、default 顺序取首个已有字段
 * @param compute - 已读出的 compute 字段
 * @returns 初始化函数（未配置时返回 undefined）
 */
function selectInitializer(options: CreateStateOptions | undefined, compute: unknown): (() => unknown) | undefined {
  if (!options) return undefined
  if ('compute' in options) return () => computeOnce(compute)
  if ('onInit' in options) return () => readInitialValue(options.onInit!())
  if ('initialValue' in options) return () => readInitialValue(options.initialValue)
  if ('default' in options) return () => readInitialValue(options.default)
  return undefined
}

/**
 * 提供 State 的初始内容。
 * @returns 首次读取时算出的值
 */
type StateInput<T> = Source<T> | (() => Source<T>)

/** compute 参数的完成值，显式 State 元组按原顺序读取。 */
export type ComputeValue<C> = C extends StateCore ? Val<C>
  : C extends () => infer Result ? Val<Result>
  : C extends readonly StateCore[] ? StateTupleValues<C>
  : Val<C>

/** compute 是 State 或 State 数组时，值类型由读取结果决定。其他情况还要算上初始值的类型。 */
type StateValue<C, T> = C extends StateCore | readonly StateCore[] ? Val<T> : ComputeValue<C> | Val<T>

/** 选项中的 compute 与位置参数采用同一完成值约定。 */
type InitializedStateValue<O, T> = O extends { compute: infer C }
  ? StateValue<C, T>
  : InitializationValue<O> | Val<T>

/**
 * 创建独立可写的 State。传入已有 State 时跟随它，写入新节点不影响原节点。
 * 直接传入 State 数组时，按原顺序读取各节点的完成值。
 * @param sideEffect - 提供来源，或处理计算结果并返回新值
 * @param initialInput - 初始值或读取时执行的函数
 * @param options - 初始化、比较和插件设置
 * @param compute - 提供初始输入。函数只在创建时算一次，State 或 State 数组会持续提供新值
 * @returns 可读写的新 State
 */
export function createState<const T extends readonly StateCore[]>(sideEffect: T): State<DirectSourceValue<T>>

/**
 * 创建独立可写的 State。直接传已有 State 会跟随它，写入新节点不影响原节点。
 * 函数来源首次读取时才计算。等待异步更新时保留已有值。
 * 对象和数组可直接取字段节点，字符串先用 val 读取。插件成员需保留可配置性。
 * 不要冻结或密封 State，也不要禁止扩展。这些操作无法控制写入权限。
 * @example
 * const count = createState(2)
 * count.set(5)
 * val(count) // 5
 * @see [State 插件目录](../plugins/README.md)
 */
export function createState<T = unknown>(): State<Val<T> | undefined>

/**
 * 创建 State 并安装插件，返回包含各插件成员的同一实例。
 */
export function createState<T, const Plugins extends StatePlugin<NoInfer<Val<T>>>[]>(
  initialInput: StateInput<T>,
  options: StateSolidjsOptions<Val<T>> & {
    /** 安装到新实例上的插件，返回类型保留这些插件提供的成员。 */
    plugin: Plugins
  },
): State<Val<T>, InstalledPluginMembers<Val<T>, Plugins>>

/**
 * 从一个来源创建可写 State，传函数时按需计算。
 */
export function createState<T>(initialInput: StateInput<T>): State<Val<T>>

/**
 * 第二项是含公开选项字段的普通对象时，用它配置第一项来源。
 */
export function createState<T>(
  initialInput: StateInput<T>,
  options: RecognizableOptions<
    StateSolidjsOptions<Val<T>> & {
      /** 这个重载返回基础 State，插件成员由插件重载推导。 */
      plugin?: never
    }
  >,
): State<Val<T>>

/**
 * 把初始化结果传给读取函数。只有 compute 指定的 State 或 State 数组会持续提供输入。
 */
export function createState<
  const O extends InitializationOptions & RequiredInitializationOption,
  T,
  const Plugins extends StatePlugin<NoInfer<InitializedStateValue<O, T>>>[] = [],
>(
  sideEffect: (computed: InitializationValue<O>) => T,
  options: O & CreateStateOptions<InitializedStateValue<O, T>, Plugins>,
): State<InitializedStateValue<O, T>, InstalledPluginMembers<InitializedStateValue<O, T>, Plugins>>

/**
 * 第一项直接给值时，仍先按 compute、onInit、initialValue、default 的顺序选取初始化方式。
 */
export function createState<
  T,
  const O extends InitializationOptions & RequiredInitializationOption,
  const Plugins extends StatePlugin<NoInfer<PositionalValue<InitializationValue<O>, T>>>[] = [],
>(
  sideEffect: T,
  options: O & CreateStateOptions<PositionalValue<InitializationValue<O>, T>, Plugins>,
): State<
  PositionalValue<InitializationValue<O>, T>,
  InstalledPluginMembers<PositionalValue<InitializationValue<O>, T>, Plugins>
>

/**
 * 把第一项的结果传给第二项函数。传 State 或 State 数组时跟随更新，传计算函数时只在创建时算一次。
 */
export function createState<const C, T, const Plugins extends StatePlugin<NoInfer<StateValue<C, T>>>[] = []>(
  compute: C,
  sideEffect: (computed: ComputeValue<C>) => T,
  options?: CreateStateOptions<StateValue<C, T>, Plugins>,
): State<StateValue<C, T>, InstalledPluginMembers<StateValue<C, T>, Plugins>>

/**
 * 第二项是普通值时直接采用它。第一项指定的初始化方式优先于配置里的同类选项。
 */
export function createState<C, T, const Plugins extends StatePlugin<NoInfer<PositionalValue<C, T>>>[] = []>(
  compute: PositionalCompute<C>,
  sideEffect: T,
  options?: CreateStateOptions<PositionalValue<C, T>, Plugins>,
): State<PositionalValue<C, T>, InstalledPluginMembers<PositionalValue<C, T>, Plugins>>

// 按参数组合创建独立节点
export function createState(first?: unknown, second?: unknown, third?: CreateStateOptions): StateCore<any> {
  /** 两项调用靠公开选项字段识别；三项调用的位置本身已经明确。 */
  const hasPositionalCompute = arguments.length >= 3 || (arguments.length === 2 && !isCreateStateOptions(second))
  /** 只有显式传了位置参数 compute，才从第二项读取。 */
  const sideEffect = hasPositionalCompute ? second : first
  const options = (arguments.length >= 3 ? third : hasPositionalCompute ? undefined : second) as
    CreateStateOptions | undefined
  /** 初始化选项在这里处理，避免 Core 再执行一次。 */
  const { plugin, name, equals, ownedWrite } = options ?? {}
  /** 显式 compute 的原始输入，选项 getter 只读取一次。 */
  const compute = hasPositionalCompute ? first : options && 'compute' in options ? options.compute : undefined

  const coreOptions = { name, equals, ownedWrite, ...createStateInputs(sideEffect, compute, hasPositionalCompute, options) }

  if (!plugin?.length) return exposeState(new StateCore(coreOptions))

  /** 当前 State 的监听函数列表。值变了就传入旧值和新值。 */
  const listeners: Array<(previous: any, current: any) => void> = []

  /** 插件与调用方共享的状态实例。 */
  const node = exposeState(new StateCore({
    ...coreOptions,
    onValueChange: (previous, current) => {
      for (const listener of listeners) listener(previous, current)
    },
  }))

  installStatePlugins(node, plugin, listener => {
    listeners.push(listener)
  })
  return node
}

/**
 * 为节点区分持续读取的来源与只执行一次的初始化，异步初始化由后续读取共用。
 * @param sideEffect - 节点读取来源
 * @param compute - 位置参数或选项提供的计算输入
 * @param hasPositionalCompute - 是否显式提供首项计算参数
 * @param options - 初始化选项
 * @returns 交给节点的初始化和读取入口
 * @example
 * const inputs = createStateInputs(3, undefined, false, undefined)
 * inputs.sideEffect // 3
 */
function createStateInputs(sideEffect: unknown, compute: unknown, hasPositionalCompute: boolean, options?: CreateStateOptions) {
  /** 函数值 State 是直接来源，不执行其中的业务函数。 */
  const hasCallback = !isState(sideEffect) && isFunction(sideEffect)

  if (hasCallback && (isState(compute) || Array.isArray(compute) && compute.every(isState)))
    return { compute, sideEffect }

  /** 初始化只运行一次，等待期间复用同一个请求。 */
  const initialize = hasPositionalCompute ? () => computeOnce(compute) : selectInitializer(options, compute)
  if (!initialize) return { sideEffect }
  if (!hasCallback) return { compute: () => initialize(), sideEffect }

  let computed: unknown
  return {
    compute: () => {
      computed = initialize()
      return computed
    },
    sideEffect: () => {
      const value = isPromiseLike(computed) ? readPromise(computed) : computed
      return untrackStateReads(() => sideEffect(value))
    },
  }
}

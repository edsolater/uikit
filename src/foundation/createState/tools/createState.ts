/**
 * State 的构建入口。
 *
 * 识别调用形式与构造选项，创建可读写的 State。
 * 后续按需计算、写入与切片由 State 实例承担。
 */
import { installStatePlugins, type InstalledPluginMembers, type StatePlugin } from '../plugins/state-plugin'
import { val, type Val } from '../read'
import type { Source } from '../source'
import { StateCore, isState, type StateSolidjsOptions } from '../core'
import { isFunction, isObjectLiteral } from '@edsolater/fnkit'
import { NotReadyError, resolve } from 'solid-js'
import { isPromiseLike, readPromise } from '../promise-like'
import { untrackStateReads } from '../auto-track-runner'
import { createStateProxy, type State } from '../state-proxy'

/**
 * 取得一次构造结果，支持值、函数、State 和 State 数组。
 * 同步结果直接返回，异步结果返回 Promise；函数返回的数组作为数据保留。
 */
function computeOnce(input: unknown): unknown {
  /**
   * 取得单项构造结果；State 尚未完成时返回等待它的 Promise。
   * 后续写入不改变已经选定的结果。
   */
  function read(input: unknown): unknown {
    if (!isState(input)) return isPromiseLike(input) ? Promise.resolve(input) : input
    /** 本次构造选定的读端，异步恢复继续等它完成。 */
    const selected = input._getCompletionReader() ?? input.accessor
    try {
      return selected()
    } catch (error) {
      if (!(error instanceof NotReadyError)) throw error
      return resolve(selected)
    }
  }
  if (isFunction(input)) return read(input())

  /** 直接传入的 State 数组需要逐项取得构造结果。 */
  const isStateArray = Array.isArray(input) && input.every(isState)

  if (!isStateArray) return read(input)
  /** 按原顺序取得的构造结果。 */
  const values = input.map(read)
  return values.some(isPromiseLike) ? Promise.all(values) : values
}

/** 构造取值的简写，字段存在时按 compute、onInit、initialValue、default 选择。 */
type InitializationOptions = {
  /** 普通默认值，函数在这里也作为数据保留。 */
  default?: unknown
  /** 明确的初始值，函数在这里也作为数据保留。 */
  initialValue?: unknown
  /** 构造时执行一次的函数。 */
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

/** 直接 State 数组保留位置，其余直接来源使用普通完成值类型。 */
type DirectSourceValue<T> = T extends readonly StateCore[] ? StateTupleValues<T> : Val<T>

/** 等待来源可先交付构造值；普通直接值在构造阶段已经覆盖它。 */
type PositionalValue<C, S> = S extends StateCore | PromiseLike<unknown> | readonly StateCore[]
  ? ComputeValue<C> | DirectSourceValue<S>
  : Val<S>

/** 已选构造字段交付的完成类型；值别名中的函数保持函数类型。 */
type InitializationValue<O> = O extends { compute: infer C }
  ? ComputeValue<C>
  : O extends { onInit: (...args: never[]) => infer C }
    ? Val<C>
    : O extends { initialValue: infer C }
      ? Val<C>
      : O extends { default: infer C }
        ? Val<C>
        : never

/** 可以作为第三项配置或带选项第二项的公开字段。 */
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
 * 第二项只有带公开选项字段的普通对象才表示 options；异步来源仍保留值语义。
 */
function isCreateStateOptions(value: unknown): value is CreateStateOptions {
  return isObjectLiteral(value) && !isPromiseLike(value) && optionKeys.some(key => key in value)
}

/**
 * 将值别名接到构造读端，函数数据不会被执行，Promise 与 State 仍取得完成值。
 */
function readInitialValue(input: unknown): unknown {
  return computeOnce(() => input)
}

/**
 * 选择选项中最具体的构造角色，字段值为 undefined 时仍按该字段处理。
 */
function selectInitializer(options: CreateStateOptions | undefined, compute: unknown): (() => unknown) | undefined {
  if (!options) return undefined
  if ('compute' in options) return () => computeOnce(compute)
  if ('onInit' in options) return () => readInitialValue(options.onInit!())
  if ('initialValue' in options) return () => readInitialValue(options.initialValue)
  if ('default' in options) return () => readInitialValue(options.default)
  return undefined
}

/** createState 的读取阶段输入，可直接提供值或计算结果的来源。 */
type StateInput<T> = Source<T> | (() => Source<T>)

/** compute 参数的完成值，显式 State 元组按原顺序读取。 */
export type ComputeValue<C> = C extends () => infer Result
  ? Val<Result>
  : C extends readonly StateCore[]
    ? StateTupleValues<C>
    : Val<C>

/** 活输入只交付读取结果，其余 compute 可先交付构造完成值。 */
type StateValue<C, T> = C extends StateCore | readonly StateCore[] ? Val<T> : ComputeValue<C> | Val<T>

/** 选项中的 compute 与位置参数采用同一完成值约定。 */
type InitializedStateValue<O, T> = O extends { compute: infer C }
  ? StateValue<C, T>
  : InitializationValue<O> | Val<T>

/**
 * 直接传入 State 数组时，读取各节点的完成值，类型保留元组位置。
 */
export function createState<const T extends readonly StateCore[]>(sideEffect: T): State<DirectSourceValue<T>>

/**
 * 创建可读写的 State，接受值、Promise、State 或计算函数。
 * 函数按需执行，重复读取复用结果；异步等待期间保留已有完成值。
 * 写入不回写上游，plugin 的成员安装到同一实例。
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
 * 从单项来源创建可写 State，函数来源保留原有的完成值推导。
 */
export function createState<T>(initialInput: StateInput<T>): State<Val<T>>

/**
 * 两项调用中，具有公开字段的第二项配置当前 sideEffect。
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
 * 从选中的构造角色取得参数；显式 State 输入持续更新，其余参数固定。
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
 * 读取阶段直接给定值时，构造别名仍按优先级完成初始化。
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
 * 两项明确来源或三项调用时，第一项是 compute，第二项是 sideEffect。
 * State 输入在读取时取完整结果；计算函数只在构造时执行一次。
 */
export function createState<const C, T, const Plugins extends StatePlugin<NoInfer<StateValue<C, T>>>[] = []>(
  compute: C,
  sideEffect: (computed: ComputeValue<C>) => T,
  options?: CreateStateOptions<StateValue<C, T>, Plugins>,
): State<StateValue<C, T>, InstalledPluginMembers<StateValue<C, T>, Plugins>>

/**
 * 第二项普通值作为 sideEffect 保留身份，位置明确的 compute 优先于选项别名。
 */
export function createState<const C, T, const Plugins extends StatePlugin<NoInfer<PositionalValue<C, T>>>[] = []>(
  compute: C,
  sideEffect: T,
  options?: CreateStateOptions<PositionalValue<C, T>, Plugins>,
): State<PositionalValue<C, T>, InstalledPluginMembers<PositionalValue<C, T>, Plugins>>

/**
 * 根据初始输入构建实例，并在返回前安装选定的插件。
 */
export function createState(first?: unknown, second?: unknown, third?: CreateStateOptions): StateCore<any> {
  /** 两项调用靠公开选项字段识别；三项调用的位置本身已经明确。 */
  const hasPositionalCompute = arguments.length >= 3 || (arguments.length === 2 && !isCreateStateOptions(second))
  /** 原始读取输入，随后只为固定参数和 State 数组建立必要的表达转换。 */
  const sideEffect = hasPositionalCompute ? second : first
  /** 创建选项独立于 compute 和 sideEffect。 */
  const options = (arguments.length >= 3 ? third : hasPositionalCompute ? undefined : second) as
    CreateStateOptions | undefined
  /** 构造角色不继续下传成 Core 的原生配置。 */
  const { plugin, name, equals, ownedWrite } = options ?? {}
  /** 显式 compute 的原始输入，选项 getter 只读取一次。 */
  const compute = hasPositionalCompute ? first : options && 'compute' in options ? options.compute : undefined

  /** 持续输入在读取时取值，不参与一次性构造求值。 */
  const liveCompute = isFunction(sideEffect) && (
    isState(compute) || Array.isArray(compute) && compute.every(isState)
  ) ? compute : undefined

  /** 一次性构造入口；默认值别名中的函数仍为数据。 */
  const initialize = liveCompute
    ? undefined
    : hasPositionalCompute ? () => computeOnce(compute) : selectInitializer(options, compute)

  /** 构造时只赋值一次，读取函数通过同一份结果绑定固定参数。 */
  let computed: unknown

  /** compute 参数先在追踪语境取得，用户函数自身不登记额外依赖。 */
  const shouldBindComputedValue = isFunction(sideEffect) && (liveCompute || initialize)

  /** 智能参数识别的结果交给既有 Core 对象配置入口。 */
  const coreOptions = {
    name,
    equals,
    ownedWrite,
    ...(initialize
      ? {
          compute: () => {
            computed = initialize()
            return computed
          },
        }
      : {}),
    sideEffect: shouldBindComputedValue
      ? () => {
          /** 本次完整输入或固定构造结果；异步等待保留原生追踪。 */
          let computeValue = computed

          if (isState(liveCompute)) computeValue = val(liveCompute)
          else if (liveCompute) computeValue = liveCompute.map(node => val(node))
          else if (isPromiseLike(computed)) computeValue = readPromise(computed)

          return untrackStateReads(() => sideEffect(computeValue))
        }
      : Array.isArray(sideEffect) && sideEffect.every(isState)
        ? () => sideEffect.map(node => val(node))
        : sideEffect,
  }

  if (!plugin?.length) return createStateProxy(new StateCore(coreOptions))

  /** 当前实例的完成值监听，供插件累积变化前后的值。 */
  const listeners: Array<(previous: any, current: any) => void> = []

  /** 插件与调用方共享的状态实例。 */
  const node = createStateProxy(new StateCore({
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

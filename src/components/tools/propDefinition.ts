/**
 * 组件字段的读取约定，以及按约定建立的 Props 控制入口。
 *
 * 为组件提供字段读取视图，为 Controller 提供允许修改的字段 State。
 *
 * 对实例输入的修改不回写调用者，也不需要重建组件。
 */
import {
  createState,
  val,
  type State,
  type Val,
} from '@/foundation'
import { getOwner, runWithOwner, untrack } from '@/foundation'
import { cacheFn, getOrInsert } from '@edsolater/fnkit'
import type {
  PropsDeclaration,
  PropSource,
} from './propsDeclaration/shadowProps'

/**
 * 一个字段交给组件的形式，以及 Controller 能否修改它。
 * 三种可控模式提供 State 写入入口；only-through-prop 仅转交原声明。
 */
export type PropDefinition =
  /**
   * 核心取得稳定的 State，作为 Source 交给实际消费者。
   * 消费者负责读取当前值，并在自己的消费作用域建立响应依赖。
   */
  | 'source'

  /**
   * 核心读取普通字段的 State 当前值；累加字段取得补充声明合并后的当前值。
   * 本次读取参与当前作用域的响应依赖收集。
   */
  | 'tracked-value'

  /**
   * 核心读取普通字段的 State 当前值；累加字段取得补充声明合并后的当前值。
   * 本次读取不收集响应依赖。
   * 不固定初值；之后再次读取，仍取得当时的当前值。
   */
  | 'untracked-value'

  /**
   * 核心直接读取上游 Props，原样取得声明，不解包 Source，也不缓存读取结果。
   * 不建立 State，不在 Controller.props 中公开该字段。
   */
  | 'only-through-prop'

/** 组件的完整字段定义表，包含可选字段。每项定义组件读到什么，以及 Controller 能否写入。 */
export type PropsDefinition<Props> = { [Key in keyof Props]-?: PropDefinition }

/** 按字段协议公开可写 State；only-through-prop 字段不进入控制入口。 */
export type WritablePropStates<
  Props,
  Definition extends PropsDefinition<Props>,
> = {
  [
    Key in keyof Props as Definition[Key] extends 'only-through-prop'
      ? never
      : Key
  ]: State<Val<Props[Key]>>
}

/** 核心实际取得的输入视图，字段按各自协议保留来源或读取当前值。 */
export type ControlledProps<
  Props,
  Definition extends PropsDefinition<Props>,
> = {
  [Key in keyof Props]: Definition[Key] extends 'only-through-prop'
    ? Props[Key]
    : Definition[Key] extends 'source'
      ? State<Val<Props[Key]>>
      : Val<Props[Key]>
}

/** 可控字段的缺省来源工厂，可从传入视图读取其它字段来计算默认来源。 */
export type DefaultPropSources<
  Props,
  Definition extends PropsDefinition<Props>,
> = {
  [
    Key in keyof Props as Definition[Key] extends 'only-through-prop'
      ? never
      : Key
  ]?: (input: ControlledProps<Props, Definition>) => Props[Key]
}

/** 定义端提供缺省来源与输出字段选择，沿用同一字段协议。 */
export type PropsControllerOptions<
  Props extends object,
  Definition extends PropsDefinition<Props>,
> = {
  /**
   * 只有当前未声明字段时才使用；显式 undefined 也算声明。
   * 首次需要时构建一次，之后读取同一来源；持续计算须返回 Source。
   */
  defaultSources?: DefaultPropSources<Props, Definition>
  /**
   * 沿用直接 Props、shadowProps 和 Plugin 的合并规则。
   * 累加字段只改本层直接声明：class 为 A、补充为 B 时，写 C 得到 B 与 C。
   */
  declaration?: Pick<
    PropsDeclaration<Props>,
    'directProps' | 'accumulates' | 'read' | 'createAccumulatedSource'
  >
  /** 按当前查询决定组件 props 是否显示字段；不取消该字段在 states 中的写入入口。 */
  omit?: (key: keyof Props) => boolean
}

/**
 * 接收已归一的 Props 与完整字段定义，为当前实例建立读取和修改入口。
 * 缺省来源与字段隐藏由 options 决定；写入不回写上游，上游来源变化后仍重新跟随来源。
 * 传入 declaration 时沿用补充声明的合并，累加字段的写入只替换直接值。
 *
 * props 交给组件，states 提供允许修改的字段 State；readProp 供结构查看读取，不开始本层字段使用。
 * 在组件或 createRoot 的作用域内创建，状态随该作用域清理。
 *
 * @example
 * import { createRoot, flush } from '@/foundation'
 * const { props, states, dispose } = createRoot((dispose) => ({
 *   ...createPropsController({ disabled: false }, { disabled: 'tracked-value' }),
 *   dispose,
 * }))
 * states.disabled.set(true) // 在创建作用域外发出指令。
 * flush()
 * props.disabled // true
 * dispose()
 */
export function createPropsController<
  Props extends object,
  const Definition extends PropsDefinition<Props>,
>(
  normalizedProps: Props,
  definition: Definition,
  options?: PropsControllerOptions<Props, Definition>,
) {
  // 保存实例归属；字段控制节点与累加来源按需建立。
  const owner = getOwner()
  const defaultSources = options?.defaultSources
  // 运行期可查询任意属性；未声明的键没有读取规则，公开 Props 类型保持原精度。
  const modes = definition as Partial<Record<PropertyKey, PropDefinition>>
  const declaration = options?.declaration
  /** 记录全部自有输入键，包括符号和不可枚举字段；此处不读取值。 */
  const ownInputKeys = untrack(() => Reflect.ownKeys(normalizedProps))
  /** 声明资格包含继承字段；只有 ownInputKeys 中的自身字段参与属性枚举。 */
  const declaredInputKeys = untrack(() => new Set(
    [...ownInputKeys, ...Reflect.ownKeys(definition)]
      .filter(key => key in normalizedProps),
  ))
  /** 累加字段分别保存直接声明资格；补充声明存在时也不能伪造直接值。 */
  const directInputKeys = declaration && untrack(() =>
    new Set([...declaredInputKeys].filter(key => key in declaration.directProps)),
  )
  const fields = new Map<
    PropertyKey,
    { state?: State<unknown>; view?: State<unknown> }
  >()
  /** 写入累加字段后，Controller 的值只接管该字段的直接贡献，补充来源继续参与。 */
  const overriddenKeys = createState<(string | symbol)[]>([])
  /**
   * 取得该字段的共享记录，不因此读取上游或创建可写 State。
   */
  const getField = (key: string | symbol) => getOrInsert(fields, key, () => ({}))
  /**
   * 取得本实例该字段的 State，首次需要时连接上游或缺省来源。
   * 累加字段只控制直接声明，补充来源仍由声明工具合并。
   */
  const getState = (key: string | symbol) => {
    const field = getField(key)
    return (field.state ??= runWithOwner(owner, () => {
      /** 累加字段的控制指令只替换本层直接贡献。 */
      const accumulated = declaration?.accumulates(key)
      const source = accumulated
        ? declaration!.directProps
        : normalizedProps
      /**
       * 首次需要时取得缺省来源，后续复用该来源而非它的当前值。
       */
      const fallback = cacheFn(() =>
        runWithOwner(owner, () =>
          defaultSources && Object.hasOwn(defaultSources, key)
            ? defaultSources[key as keyof typeof defaultSources]?.(propsForDefaults)
            : undefined,
        ),
      )
      /** 首次归属决定跟随输入还是工厂结果，之后不再探测字段是否出现。 */
      const declared = accumulated ? directInputKeys!.has(key) : declaredInputKeys.has(key)
      const state: State<unknown> = createState<unknown>(
        () => (declared ? Reflect.get(source, key) : fallback()),
      )
      if (!accumulated) return state
      const set = state.set
      /**
       * 首次写入时使合并层改用 Controller 的直接贡献。
       */
      state.set = value => {
        const result = set.call(state, value)
        overriddenKeys.set(keys => (keys.includes(key) ? keys : [...keys, key]))
        return result
      }
      return state
    }))
  }
  // 合并时仅替换 Controller 已写入的直接声明，由属性合并层处理字段值。
  const directOverrides: PropSource = {
    /**
     * 只报告已经显式写入的字段。
     */
    has: key => val(overriddenKeys).includes(key as string | symbol),
    /**
     * 读取 Controller 写入后本层的当前值，由字段合并规则处理空值。
     */
    read: key => val(getState(key as string | symbol)),

    /**
     * 交出可延后读取的字段状态。需要判断空值是否截断补充层时，合并策略再读取当前值。
     */
    readContribution(key) {
      /** Controller 当前层的字段状态。 */
      const field = getState(key as string | symbol)

      return {
        /** 本层参与合并的值来源。 */
        value: field,

        /**
         * 当前值为空时，使用该字段已有的空值截断规则。
         */
        get stopsLower() {
          return val(field) === undefined
        },
      }
    },
  }
  /**
   * 读取可控字段的完成值，only-through-prop 字段保留原声明。
   * 例如结构查看先读 label，不会因此使下层失去该字段，也不预建核心的 State。
   */
  function readProp<Key extends keyof Props>(
    key: Key,
  ): Definition[Key] extends 'only-through-prop' ? Props[Key] : Val<Props[Key]>
  function readProp(key: PropertyKey): unknown
  function readProp(key: PropertyKey): unknown {
    if (
      !Object.hasOwn(definition, key) ||
      modes[key] === 'only-through-prop'
    ) {
      return declaredInputKeys.has(key as string | symbol) ? Reflect.get(normalizedProps, key) : undefined
    }
    return declaration?.accumulates(key)
      ? declaration.read(key, directOverrides)
      : val(getState(key as string | symbol))
  }
  /**
   * 按字段协议读取当前输入；未声明读取规则的字段直接交回上游值。
   */
  const read = (key: string | symbol) => {
    if (!Object.hasOwn(definition, key))
      return declaredInputKeys.has(key) ? Reflect.get(normalizedProps, key) : undefined
    const mode = modes[key]
    if (mode === 'only-through-prop') return declaredInputKeys.has(key) ? Reflect.get(normalizedProps, key) : undefined
    if (mode === 'source') {
      const field = getField(key)
      return (field.view ??= runWithOwner(owner, () =>
        declaration?.accumulates(key)
          ? declaration.createAccumulatedSource(key, directOverrides)
          : getState(key),
      ))
    }
    return mode === 'untracked-value'
      ? untrack(() => readProp(key))
      : readProp(key)
  }
  /**
   * 按初次声明及缺省规则建立组件的字段视图。
   * 字段的值仍由读取约定决定，隐藏不改变 states 的控制能力。
   */
  const view = (
    defaults?: DefaultPropSources<Props, Definition>,
    projection?: PropsControllerOptions<Props, Definition>,
  ) => {
    /** 缺省分组和调用方的声明一起确定实例可见的字段。 */
    const keys = [...new Set([
      ...ownInputKeys,
      ...Reflect.ownKeys(defaults ?? {}).filter(key => !declaredInputKeys.has(key)),
    ])]
    /**
     * 判断字段在此视图是否可见，由初始声明和缺省来源决定。
     */
    const has = (key: string | symbol) =>
      !projection?.omit?.(key as keyof Props) &&
      (declaredInputKeys.has(key) ||
        Boolean(defaults && Object.hasOwn(defaults, key)))
    return new Proxy(
      {},
      {
        get: (_, key) =>
          projection?.omit?.(key as keyof Props) ? undefined : read(key),
        has: (_, key) => has(key),
        ownKeys: () => keys.filter(has),
        getOwnPropertyDescriptor: (_, key) => {
          if (!keys.includes(key) || !has(key)) return
          const descriptor =
            Object.getOwnPropertyDescriptor(normalizedProps, key) ??
            (!declaredInputKeys.has(key) && defaults
              ? Object.getOwnPropertyDescriptor(defaults, key)
              : undefined)
          return {
            enumerable: descriptor?.enumerable ?? true,
            configurable: true,
            get: () => read(key),
          }
        },
      },
    ) as ControlledProps<Props, Definition>
  }
  // 缺省工厂可读取完整输入；对组件的字段隐藏只应用于最终 props。
  const propsForDefaults = view()
  const states = {} as WritablePropStates<Props, Definition>
  // 只为允许控制的字段提供入口，实际访问时才取得 State。
  for (const key of Reflect.ownKeys(definition)) {
    if (
      modes[key] === 'only-through-prop' ||
      (!declaredInputKeys.has(key) && !(defaultSources && Object.hasOwn(defaultSources, key)))
    ) continue
    Object.defineProperty(states, key, {
      enumerable: true,
      get() {
        const state = getState(key)
        // 原生惰性计算先取得初值，再接受首次指令；不求值其它字段。
        untrack(state.accessor)
        return state
      },
    })
  }
  return {
    props: view(defaultSources, options),
    states,
    readProp,
  }
}

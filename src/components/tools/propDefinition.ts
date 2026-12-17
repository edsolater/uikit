/**
 * 组件字段的读取约定，以及按约定建立的 Props 控制入口。
 *
 * 组件按字段协议取得输入，Controller 按键取得实例的 State 视图。
 *
 * 指令写入已有 State 时转交该来源，普通输入只在本实例创建写入目标。
 */
import {
  createState,
  undefinedState,
  val,
  type State,
  type Val,
} from '@/foundation'
import { createMemo, getOwner, onCleanup, runWithOwner, untrack } from '@/foundation'
import { createFieldState } from '@/foundation/createState/field-state'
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
   * Controller 查询时才建立只读 State，回调本身始终作为值交付。
   */
  | 'only-through-prop'

/** 组件的完整字段定义表，包含可选字段。每项定义组件读到什么，以及 Controller 能否写入。 */
export type PropsDefinition<Props> = { [Key in keyof Props]-?: PropDefinition }

/** 按公开字段名取得 State；能否写入由字段协议决定。 */
export type ControllerProps<Props> = <Key extends keyof Props>(key: Key) => State<Val<Props[Key]>>

/** 数字键与同名字符串指向同一个属性，查询和禁写检查必须采用相同的键。 */
function fieldKey(key: PropertyKey) {
  return typeof key === 'number' ? String(key) : key
}

/** 公共规则只列基础设施字段，其余字段统一交付来源。 */
type FieldMode<Definition, Key> = Key extends keyof Definition ? Definition[Key] : 'source'

/** 核心实际取得的输入视图，字段按各自协议保留来源或读取当前值。 */
export type ControlledProps<
  Props,
  Definition extends Record<string, PropDefinition>,
> = {
  [Key in keyof Props]: FieldMode<Definition, Key> extends 'only-through-prop'
    ? Props[Key]
    : FieldMode<Definition, Key> extends 'source'
      ? State<Val<Props[Key]>>
      : Val<Props[Key]>
}

/** 可控字段的缺省来源工厂，可从传入视图读取其它字段来计算默认来源。 */
export type DefaultPropSources<
  Props,
  Definition extends Record<string, PropDefinition>,
> = {
  [
    Key in keyof Props as FieldMode<Definition, Key> extends 'only-through-prop'
      ? never
      : Key
  ]?: (input: ControlledProps<Props, Definition>) => Props[Key]
}

/** 定义端提供缺省来源与输出字段选择，沿用同一字段协议。 */
export type PropsControllerOptions<
  Props extends object,
  Definition extends Record<string, PropDefinition>,
> = {
  /**
   * 只有当前未声明字段时才使用；显式 undefined 也算声明。
   * 首次需要时构建一次，之后读取同一来源；持续计算须返回 Source。
   */
  defaultSources?: DefaultPropSources<Props, Definition>
  /** 业务字段可以单独限制写入，不改变读取方式。 */
  readonlyProps?: readonly PropertyKey[]
  /**
   * 沿用直接 Props、shadowProps 和 Plugin 的合并规则。
   * 累加字段只改本层直接声明：class 为 A、补充为 B 时，写 C 得到 B 与 C。
   */
  declaration?: Pick<
    PropsDeclaration<Props>,
    'directProps' | 'accumulates' | 'createAccumulatedSource'
  >
  /** 按当前查询决定组件核心是否看到该字段；Controller 仍按实例的原始声明查询。 */
  omit?: (key: keyof Props) => boolean
}

/**
 * 接收已归一的 Props 与公共字段规则，为当前实例建立读取和修改入口。
 * 缺省来源与字段隐藏由 options 决定；写入直接传入的 State 会修改该来源。
 * 传入 declaration 时沿用补充声明的合并，累加字段的写入只替换直接值。
 *
 * props 交给组件；getPropStateProxy 供 Controller 按需查询。readProp 供结构查看借读，不开始本层字段使用。
 * 在组件或 createRoot 的作用域内创建，状态随该作用域清理。
 *
 * @example
 * import { createRoot, flush } from '@/foundation'
 * const { props, getPropStateProxy, dispose } = createRoot((dispose) => ({
 *   ...createPropsController({ disabled: false }, { disabled: 'tracked-value' }),
 *   dispose,
 * }))
 * getPropStateProxy('disabled').set(true) // 在创建作用域外发出指令。
 * flush()
 * props.disabled // true
 * dispose()
 */
export function createPropsController<
  Props extends object,
  const Definition extends Record<string, PropDefinition>,
>(
  normalizedProps: Props,
  definition: Definition,
  options?: PropsControllerOptions<Props, Definition>,
) {
  /** 节点即使从事件回调中首次取得，也随组件实例清理。 */
  const owner = getOwner()
  /** 初次需要缺省值时才向组件定义索取来源。 */
  const defaultSources = options?.defaultSources
  /** 公共字段保留自己的读取规则，统一来源的业务字段单独检查写入限制。 */
  const modes = definition as Partial<Record<PropertyKey, PropDefinition>>
  function modeOf(key: string | symbol) {
    if (Object.hasOwn(definition, key)) return modes[key]
    // 对象协议探测不能凭空产生可调用字段，否则 Promise 会将 Props 当成 thenable。
    if (typeof key === 'string' && key !== 'then' && !(key in Object.prototype))
      return 'source'
  }
  /** 逐层声明负责合并补充来源，单独的本地 State 只代表本层贡献。 */
  const declaration = options?.declaration
  /** 记录全部自有输入键，包括符号和不可枚举字段；此处不读取值。 */
  const ownInputKeys = untrack(() => Reflect.ownKeys(normalizedProps))
  /** 声明图已把业务原型的输入登记成自己的键；直接接收对象时还要核对继承字段。 */
  const declaredInputKeys = untrack(() => {
    const candidateKeys = declaration ? ownInputKeys : [...ownInputKeys, ...Reflect.ownKeys(definition)]
    return new Set(candidateKeys.filter(key => key in normalizedProps))
  })
  /** 实例只接受创建时已有的缺省字段，工厂留到实际需要其来源时执行。 */
  const defaultKeys = defaultSources && untrack(() => new Set(Reflect.ownKeys(defaultSources)))
  /** 补充声明存在时也不能伪造直接值。 */
  const directInputKeys = declaration && untrack(() =>
    new Set([...declaredInputKeys].filter(key => key in declaration.directProps)),
  )
  /** 同一字段复用本地写入节点和交给消费者的来源；普通 source 字段两者共享同一 State。 */
  let nodesByKey: Map<
    PropertyKey,
    {
      /** 本层可覆盖的值；累加字段只代表直接贡献。 */
      localState?: State<unknown>
      /** 合并或透传后的读取视图；普通 source 字段可复用 localState。 */
      sourceView?: State<unknown>
    }
  > | undefined
  /** 累加字段首次受控写入时，通知已连接的消费端。 */
  let overriddenDirectKeys: State<(string | symbol)[]> | undefined
  const getOverriddenDirectKeys = () =>
    (overriddenDirectKeys ??= runWithOwner(owner, () => createState<(string | symbol)[]>([])))
  /** 只有需要执行缺省工厂时才建立它的输入视图。 */
  let propsForDefaults: ControlledProps<Props, Definition> | undefined
  /**
   * 取得该字段的共享记录，不因此读取上游或创建可写 State。
   */
  const getFieldNodes = (key: string | symbol) =>
    getOrInsert((nodesByKey ??= new Map()), key, () => ({}))
  /**
   * 本实例字段只跟随直接输入或缺省来源，补充声明保留在消费视图。
   */
  const getLocalState = (key: string | symbol) => {
    /** 同一实例的核心与 Controller 可以独立取得同一个本地节点。 */
    const nodes = getFieldNodes(key)
    return (nodes.localState ??= runWithOwner(owner, () => {
      /** 累加字段的控制指令只替换本层直接贡献。 */
      const accumulated = declaration?.accumulates(key)
      /** 本地节点跟随这一层；累加字段的其他贡献留给声明工具合并。 */
      const inputProps = declaration?.directProps ?? normalizedProps
      /** 首次归属决定跟随输入还是工厂结果，之后不再探测字段是否出现。 */
      const hasInput = (directInputKeys ?? declaredInputKeys).has(key)
      /** 只为实际采用缺省来源的字段缓存工厂结果。 */
      const readSource: () => unknown = hasInput
        ? () => Reflect.get(inputProps, key)
        : defaultSources && defaultKeys?.has(key)
          ? cacheFn(() => runWithOwner(owner, () =>
            defaultSources[key as keyof typeof defaultSources]?.(propsForDefaults ??= createInputView()),
          ))
          : () => undefined
      // JSX 在实际渲染位置创建，使用当地 Provider 和清理作用域。
      const source = key === 'children'
        ? () => (readChildren ?? readSource)()
        : createMemo(readSource, { lazy: true })
      return createFieldState(source, () => {
        if (accumulated || (!hasInput && declaredInputKeys.has(key)))
          getOverriddenDirectKeys().set(keys => (keys.includes(key) ? keys : [...keys, key]))
      })
    }))
  }

  /**
   * Controller 按定义取得字段 State，允许首次写入省略的可控字段。
   * 可控字段交出本地写入节点，透传字段只交出跟随上游的读端。查询本身不求值。
   */
  function getPropStateProxy<Key extends keyof Props>(key: Key): State<Val<Props[Key]>>
  function getPropStateProxy(name: PropertyKey): unknown {
    const key = fieldKey(name)
    const mode = modeOf(key)
    if (!mode && !declaredInputKeys.has(key)) return undefinedState
    if (mode && mode !== 'only-through-prop' && !options?.readonlyProps?.some(item => fieldKey(item) === key))
      return getLocalState(key)

    /** 透传值仍由上游提供，Controller 通过独立读端观察它。 */
    const nodes = getFieldNodes(key)
    return (nodes.localState ??= runWithOwner(owner, () => {
      /** 回调作为字段值交付，只有实际消费者决定何时调用。 */
      const forwardedState = createFieldState(() => Reflect.get(declaration?.directProps ?? normalizedProps, key))
      forwardedState.set = () => {
        throw new TypeError(`字段 ${String(key)} 只允许通过 Props 提供，无法由 Controller 写入`)
      }
      return forwardedState
    }))
  }

  /** 合并时仅替换 Controller 已写入的直接声明，由属性合并层处理字段值。 */
  const directOverrides: PropSource = {
    /**
     * 只报告已经显式写入的字段。
     */
    has: key => val(getOverriddenDirectKeys()).includes(key as string | symbol),
    /**
     * 读取 Controller 写入后本层的当前值，由字段合并规则处理空值。
     */
    read: key => val(getLocalState(key as string | symbol)),

    /**
     * 交出可延后读取的字段状态。需要判断空值是否截断补充层时，合并策略再读取当前值。
     */
    readContribution(key) {
      /** Controller 当前层的字段状态。 */
      const field = getLocalState(key as string | symbol)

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
  ): FieldMode<Definition, Key> extends 'only-through-prop' ? Props[Key] : Val<Props[Key]>
  function readProp(key: PropertyKey): unknown
  function readProp(key: PropertyKey): unknown {
    key = fieldKey(key)
    const mode = modeOf(key)
    if (!mode || mode === 'only-through-prop') {
      return declaredInputKeys.has(key as string | symbol) ? Reflect.get(normalizedProps, key) : undefined
    }
    return readControlledProp(key)
  }
  /**
   * 读取已确认受控字段的当前贡献；入口各自确认模式，值读取不重复分类或缓存当前结果。
   */
  function readControlledProp(key: PropertyKey): unknown {
    return val(getSourceView(key as string | symbol))
  }
  /** 仅消费视图可以读取补充值，不能将其作为指令写入的目标。 */
  function getSourceView(key: string | symbol) {
    if (declaration?.accumulates(key) || (directInputKeys && !directInputKeys.has(key) && declaredInputKeys.has(key))) {
      const nodes = getFieldNodes(key)
      return (nodes.sourceView ??= runWithOwner(owner, () =>
        declaration!.accumulates(key)
          ? declaration!.createAccumulatedSource(key, directOverrides)
          : createState<unknown>(() => directOverrides.has(key) ? directOverrides.read(key) : Reflect.get(normalizedProps, key)),
      ))
    }
    return getPropStateProxy(key as keyof Props)
  }
  /** 保留当前出口的子树，避免相邻条件内容的更新重建同一批节点。 */
  let readChildren: (() => unknown) | undefined
  /** 核心与缺省工厂按同一协议读取字段。 */
  const readCoreProp = (key: string | symbol) => {
    const mode = modeOf(key)
    if (!mode || mode === 'only-through-prop') return declaredInputKeys.has(key) ? Reflect.get(normalizedProps, key) : undefined
    if (mode === 'source') {
      if (key === 'children' && declaredInputKeys.has(key) && !options?.readonlyProps?.includes(key)) {
        // 渲染重跑时新出口可以先建立，随后旧作用域的清理不能误删新出口。
        const outlet = createMemo(() => Reflect.get(normalizedProps, key), { lazy: true })
        readChildren = outlet
        onCleanup(() => { if (readChildren === outlet) readChildren = undefined })
      }
      return getSourceView(key)
    }
    if (mode !== 'untracked-value') return readControlledProp(key)
    return untrack(() => {
      // 不跟踪的普通输入可直接读取，等控制查询或缺省来源实际需要时才建字段状态。
      if (!declaration?.accumulates(key) && declaredInputKeys.has(key) && !nodesByKey?.get(key)?.localState)
        return val(Reflect.get(normalizedProps, key))
      return readControlledProp(key)
    })
  }
  /**
   * 按初次声明及缺省规则建立组件的字段视图。
   * 字段的值仍由读取约定决定，隐藏不改变 Controller 的查询资格。
   */
  const createInputView = (
    defaults?: DefaultPropSources<Props, Definition>,
    projection?: PropsControllerOptions<Props, Definition>,
  ) => {
    /** 缺省分组和调用方的声明一起确定实例可见的字段。 */
    const keys = defaults && defaultKeys
      ? [...new Set([...ownInputKeys, ...[...defaultKeys].filter(key => !declaredInputKeys.has(key))])]
      : ownInputKeys
    /**
     * 判断字段在此视图是否可见，由初始声明和缺省来源决定。
     */
    const has = (key: string | symbol) =>
      !projection?.omit?.(key as keyof Props) &&
      (declaredInputKeys.has(key) ||
        Boolean(defaults && defaultKeys?.has(key)))
    return new Proxy(
      {},
      {
        get: (_, key) =>
          projection?.omit?.(key as keyof Props) ? undefined : readCoreProp(key),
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
            get: () => readCoreProp(key),
          }
        },
      },
    ) as ControlledProps<Props, Definition>
  }
  return {
    props: createInputView(defaultSources, options),
    getPropStateProxy,
    readProp,
  }
}

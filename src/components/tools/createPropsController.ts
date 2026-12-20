/** 本层输入与组件消费视图共用稳定的 Source，补充声明只参与消费。 */
import {
  createState,
  state,
  undefinedState,
  val,
  type State,
  type Val,
} from '@/foundation'
import { createMemo, getOwner, onCleanup, runWithOwner, untrack } from '@/foundation'
import { cacheFn, getOrInsert } from '@edsolater/fnkit'
import type {
  PropsDeclaration,
  PropSource,
} from './propsDeclaration/shadowProps'

/**
 * 按字段名取得本层输入的 State。
 * @param key - 要读取的属性名
 * @returns 跟踪该属性的 State
 */
export type ControllerProps<Props> = <Key extends keyof Props>(key: Key) => State<Val<Props[Key]>>

/**
 * 统一查询和读取时用的属性键。
 * @param key - 调用方传入的键
 * @returns 数字转成字符串，其他键保持原样
 */
function fieldKey(key: PropertyKey) {
  return typeof key === 'number' ? String(key) : key
}

/** 缺省来源仅在字段未声明时构建。 */
type DefaultPropSources<Props> = {
  [Key in keyof Props]?: (input: Props) => Props[Key]
}

export type PropsControllerOptions<Props extends object> = {
  /**
   * 只有当前未声明字段时才使用；显式 undefined 也算声明。
   * 首次需要时构建一次，之后读取同一来源；持续计算须返回 Source。
   */
  defaultSources?: DefaultPropSources<Props>
  /**
   * 沿用直接 Props、shadowProps 和 Plugin 的合并规则。
   * 累加字段只改本层直接声明：class 为 A、补充为 B 时，写 C 得到 B 与 C。
   */
  declaration?: Pick<
    PropsDeclaration<Props>,
    'directProps' | 'accumulates' | 'createAccumulatedSource'
  >
  /**
   * 按当前查询决定组件核心是否看到该字段；Controller 仍按实例的原始声明查询。
   * @param key - 要检查的属性名
   * @returns 需要对核心隐藏时为真
   */
  omit?: (key: keyof Props) => boolean
}

/**
 * 为每个实例建立按需读取的 Source 视图和 Controller 字段入口。
 * 核心消费合并后的来源，指令只写本层输入。由消费者决定何时用 val 取值。
 * @param normalizedProps - 归一后的输入来源
 * @param options - 默认值和字段读取规则
 * @returns 组件实例的属性控制器
 * @example
 * createPropsController(normalizedProps, options) // 同一字段可反复取得稳定来源
 */
export function createPropsController<Props extends object>(
  normalizedProps: Props,
  options?: PropsControllerOptions<Props>,
) {
  /** 节点即使从事件回调中首次取得，也随组件实例清理。 */
  const owner = getOwner()
  /** 初次需要缺省值时才向组件定义索取来源。 */
  const defaultSources = options?.defaultSources
  /** 逐层声明负责合并补充来源，单独的本地 State 只代表本层贡献。 */
  const declaration = options?.declaration
  /** 记录全部自有输入键，包括符号和不可枚举字段；此处不读取值。 */
  const ownInputKeys = untrack(() => Reflect.ownKeys(normalizedProps))
  /** 实例只接受创建时已有的缺省字段，工厂留到实际需要其来源时执行。 */
  const defaultKeys = defaultSources && untrack(() => new Set(Reflect.ownKeys(defaultSources)))
  /** 声明图已把业务原型的输入登记成自己的键；直接接收对象时还要核对继承字段。 */
  const declaredInputKeys = untrack(
  // 汇总输入和默认值提供的候选字段
  () => {
    const candidateKeys = !declaration && defaultKeys ? [...ownInputKeys, ...defaultKeys] : ownInputKeys
    return new Set(candidateKeys.filter(key => key in normalizedProps))
  })
  /** 补充声明存在时也不能伪造直接值。 */
  const directInputKeys = declaration && untrack(() =>
    new Set([...declaredInputKeys].filter(key => key in declaration.directProps)),
  )
  /** 普通字段读写共享同一个 State，存在补充声明时另存消费来源。 */
  let nodesByKey: Map<
    PropertyKey,
    {
      /** 本层可覆盖的值；累加字段只代表直接贡献。 */
      localState?: State<unknown>
      /** 合并本层与补充声明后的读取视图。 */
      sourceView?: State<unknown>
    }
  > | undefined
  /** 累加字段首次受控写入时，通知已连接的消费端。 */
  let overriddenDirectKeys: State<(string | symbol)[]> | undefined
  const getOverriddenDirectKeys = () =>
    (overriddenDirectKeys ??= runWithOwner(owner, () => createState<(string | symbol)[]>([])))
  /** 只有需要执行缺省工厂时才建立它的输入视图。 */
  let propsForDefaults: Props | undefined
  /**
   * 取出同一字段共用的记录，首次访问时只建空记录。
   * @param key - 要查的字段名
   * @returns 该字段的记录，此时还不用读值或创建 State
   */
  const getFieldNodes = (key: string | symbol) =>
    getOrInsert((nodesByKey ??= new Map()), key, () => ({}))
  /**
   * 本实例字段只跟随直接输入或缺省来源，补充声明保留在消费视图。
   * @param key - 组件字段名
   * @returns 本实例持有的可写状态
   * @example
   * getLocalState('value') // 同一字段复用本地状态
   */
  const getLocalState = (key: string | symbol) => {
    /** 同一实例的核心与 Controller 可以独立取得同一个本地节点。 */
    const nodes = getFieldNodes(key)
    return (nodes.localState ??= runWithOwner(owner,
    // 读取当前字段，累加时只替换本层贡献
    () => {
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
      return state(source, {
        writeThrough: true,
        // 写入后通知仍依赖原声明的读取者
        afterWrite() {
          if (accumulated || (!hasInput && declaredInputKeys.has(key)))
            getOverriddenDirectKeys().set(keys => (keys.includes(key) ? keys : [...keys, key]))
        },
      })
    }))
  }

  /**
   * 跳过 Object.prototype 上的属性和 then，避免 Promise 把 Props 当成异步结果。
   * @param key - 要访问的属性键
   * @returns 普通字符串字段可作为输入，符号键不参与
   */
  function isInput(key: string | symbol) {
    return typeof key === 'string' && key !== 'then' && !(key in Object.prototype)
  }

  /**
   * 查询不求值，省略的输入也能在首次写入时通知已有消费者。
   * @param key - 要跟踪的属性名
   * @returns 该属性的稳定 State
   */
  function getPropState<Key extends keyof Props>(key: Key): State<Val<Props[Key]>>
  // 按字段名取得对应的属性状态
  function getPropState(name: PropertyKey): unknown {
    const key = fieldKey(name)
    return isInput(key) ? getLocalState(key) : undefinedState
  }

  /** 合并时仅替换 Controller 已写入的直接声明，由属性合并层处理字段值。 */
  const directOverrides: PropSource = {
    // 只认本层显式写过的字段
    has: key => val(getOverriddenDirectKeys()).includes(key as string | symbol),
    // 读取控制器写入的本地值，留给合并规则处理空值
    read: key => val(getLocalState(key as string | symbol)),

    // 交出可延后读取的字段状态。需要判断空值是否截断补充层时，合并策略再读取当前值
    readContribution(key) {
      /** Controller 当前层的字段状态。 */
      const field = getLocalState(key as string | symbol)

      return {
        /** 本层参与合并的值来源。 */
        value: field,

        /**
         * 判断是否停止读取更低优先级的声明。
         * @returns 本层字段值为 undefined 时停止
         */
        get stopsLower() {
          return val(field) === undefined
        },
      }
    },
  }
  /**
   * 仅消费视图可以读取补充值，不能将其作为指令写入的目标。
   * @param key - 目标字段名
   * @returns 累加字段合并各层来源。仅由补充层声明的字段优先读取本层后续写入的值，其余字段复用本地状态
   * @example
   * getSourceView('class') // 取得跟随类名声明变化的来源
   */
  function getSourceView(key: string | symbol) {
    if (declaration?.accumulates(key) || (directInputKeys && !directInputKeys.has(key) && declaredInputKeys.has(key))) {
      const nodes = getFieldNodes(key)
      return (nodes.sourceView ??= runWithOwner(owner,
      // 对累加字段建立来源，其余字段按需读取
      () =>
        declaration!.accumulates(key)
          ? declaration!.createAccumulatedSource(key, directOverrides)
          : createState<unknown>(() => directOverrides.has(key) ? directOverrides.read(key) : Reflect.get(normalizedProps, key)),
      ))
    }
    return getLocalState(key)
  }
  /**
   * 保留当前出口的子树，避免相邻条件内容的更新重建同一批节点。
   * @returns 当前出口保留的子内容
   */
  let readChildren: (() => unknown) | undefined
  /**
   * 核心与缺省工厂均取得来源。
   * @param key - 输入字段名
   * @returns 核心可读取的来源
   */
  const readCoreProp = (key: string | symbol) => {
    if (!isInput(key)) return declaredInputKeys.has(key) ? Reflect.get(normalizedProps, key) : undefined
    if (key === 'children' && declaredInputKeys.has(key)) {
      // 在子内容的消费作用域创建 JSX，旧出口清理时保留已接替它的新出口。
      const outlet = createMemo(() => Reflect.get(normalizedProps, key), { lazy: true })
      readChildren = outlet
      onCleanup(() => { if (readChildren === outlet) readChildren = undefined })
    }
    return getSourceView(key)
  }
  /**
   * 按初次声明及缺省规则建立组件的字段视图。
   * 隐藏不改变 Controller 的查询资格。
   * @param defaults - 未声明字段的默认来源
   * @param projection - 筛选或投影字段的规则
   * @returns 按可见字段读取的输入视图
   * @example
   * createInputView(defaults, projection) // 隐藏字段不改变控制器
   */
  const createInputView = (
    defaults?: DefaultPropSources<Props>,
    projection?: PropsControllerOptions<Props>,
  ) => {
    /** 缺省分组和调用方的声明一起确定实例可见的字段。 */
    const keys = defaults && defaultKeys
      ? [...new Set([...ownInputKeys, ...[...defaultKeys].filter(key => !declaredInputKeys.has(key))])]
      : ownInputKeys
    /**
     * 判断字段在此视图是否可见，由初始声明和缺省来源决定。
     * @param key - 待查字段名
     * @returns 字段是否可见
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
        // 为可见字段提供属性描述，隐藏字段不参与枚举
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
    ) as Props
  }
  return {
    props: createInputView(defaultSources, options),
    getPropState,
  }
}

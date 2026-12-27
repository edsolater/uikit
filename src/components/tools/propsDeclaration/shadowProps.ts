/**
 * 组织组件的直接声明、shadowProps 与 use，并在读取时认领字段。
 *
 * 首次渲染确定来源位置及各自提供的字段，后续从这些位置按需读取当前值。自动交接传递消费权：先读取者取得声明，同一读取者可重复使用。
 * 下层遵守本接口，不通过展开原始对象恢复已经消费的字段。
 */
import { getOrInsert, isObjectLike, type MayArray } from '@edsolater/fnkit'
import { createState, state, val, type Source, type State } from '@/foundation'
import {
  createMemo,
  getOwner,
  runWithOwner,
  untrack,
} from '@/foundation'
import { collectPluginDeclarations, createUseScope, type UseInput } from './plugins'

/** 分别提取联合的每个分支，避免合并后丢失判别字段与值的对应关系。 */
type SupplementalFields<Props> = Props extends unknown
  ? Partial<Omit<Props, 'children' | 'ref' | 'shadowProps' | 'use'>>
  : never

/** 组件共同拥有的补充声明入口，具体字段来自接收层的 Props。 */
export interface PropsDeclarationInput<Props extends object = object> {
  shadowProps?: Source<MayArray<SupplementalFields<Props> & PropsDeclarationInput<Props>> | undefined>
  /** 函数收到本层共享的 Props Promise 代理，字段可先作为 Source 交给插件。 */
  use?: Source<UseInput<Props> | undefined>
}

/** 单字段的来源保留惰性，普通字段不执行 Source。 */
export interface PropSource {
  /**
   * 判断来源是否声明了属性。
   * @param key - 属性名
   * @returns 存在声明时为真
   */
  has(key: PropertyKey): boolean
  /**
   * 读取来源中的属性。
   * @param key - 属性名
   * @returns 该来源提供的值
   */
  read(key: PropertyKey): unknown
  /**
   * 读取本层的值，确认还要不要继续查找低优先级声明。
   * @param key - 属性名
   * @returns 本层的值及是否停止查找下层
   */
  readContribution?(key: PropertyKey): PropContribution
}

/** 这一层提供的值，以及是否停止读取低优先级声明。 */
export interface PropContribution {
  value: unknown
  stopsLower: boolean
}

/** 本次字段选择保留终止位置；values 内仍是未求值的原 Source 或上层输出。 */
export interface PropSelection {
  values: readonly unknown[]
  stopsLower: boolean
}

/** 字段拥有者提供完整累加规则；选择原始参与者与读取完成值分开，保留 Source 惰性。 */
export interface PropAccumulation {
  /**
   * 判断字段是否需要累加。
   * @param key - 属性名
   * @returns 适用累加规则时为真
   */
  matches(key: PropertyKey): boolean
  /**
   * 选出参与累加的来源。
   * @param key - 属性名
   * @param sources - 按优先级排列的候选来源
   * @param direct - 替换首层的本地声明
   * @returns 本次选择结果
   */
  collect(
    key: PropertyKey,
    sources: readonly PropSource[],
    direct?: PropSource,
  ): PropSelection
  /**
   * 合并字段值。
   * @param sources - 各层参与合并的值
   * @returns 合并后的字段值
   */
  merge(sources: readonly unknown[]): unknown
}

/** 字段拥有者可以指定累加规则，默认选最高优先级的已声明来源。 */
export interface PropsDeclarationOptions {
  /** 累加字段随实际读取认领来源；普通覆盖字段预先认领实际选中的来源。 */
  accumulate?: PropAccumulation
  /**
   * 判断组件是否需要用 State 跟踪这个字段的变化。
   * @param key - 属性名
   * @returns 需要持续跟踪时为真
   */
  needsSource?: (key: PropertyKey) => boolean
}

/** 本层供基础设施探测、核心消费和显式交接使用的同一份声明入口。 */
export interface PropsDeclaration<Props extends object> {
  /** 控制设施使用本层直接声明，不以合并结果替代直接贡献。 */
  readonly directProps: Props
  /** 已合并的输入，供设施解释；读取不会开始当前层的字段认领。 */
  readonly resolvedProps: Props
  /**
   * 判断字段是否累加各层声明。
   * @param key - 属性名
   * @returns 需要累加时为真
   */
  accumulates(key: PropertyKey): boolean
  /**
   * 核心读取前连接处理后的 shadowProps/use 容器；不读取其它字段，也不建立消费视图。
   * @param props - 补充的节点声明
   */
  connectSupplementalProps(props: object, pluginLayers?: (() => object | undefined)[]): void
  /**
   * 记录属性读取，供后续判断哪些字段已用过。
   * @returns 读取时标记字段的属性视图
   */
  markUsedOnRead(): Props
  /**
   * 记录指定视图的字段读取。
   * @param view - 要跟踪的视图
   * @returns 读取时标记字段的视图
   */
  markUsedOnRead<View extends object>(view: View): View
  /**
   * 为当前读取者认领属性。
   * @param key - 属性名
   * @returns 能否取得该属性
   */
  claim(key: PropertyKey): boolean
  /**
   * 读取合并后的属性。
   * @param key - 属性名
   * @param direct - 可选的首层替代声明
   * @returns 当前生效的属性值
   */
  read<Key extends keyof Props>(key: Key, direct?: PropSource): Props[Key]
  /**
   * 读取合并后的属性。
   * @param key - 属性名
   * @param direct - 可选的首层替代声明
   * @returns 当前生效的属性值
   */
  read(key: PropertyKey, direct?: PropSource): unknown
  /**
   * 为累加字段建立来源，沿当前消费身份选择参与者；实例设施负责缓存视图。
   * @param key - 要累加的字段
   * @param direct - 可选的首层替代声明
   * @returns 跟踪合并结果的 State
   */
  createAccumulatedSource(
    key: PropertyKey,
    direct?: PropSource,
  ): State<unknown>
}

interface DeclarationScope {
  /**
   * 判断输入是否包含指定字段。
   * @param key - 属性名
   * @returns 已提供该字段时为真
   */
  hasInput(key: PropertyKey): boolean
  /**
   * 检查读取者能否看到属性。
   * @param key - 属性名
   * @param reader - 本次读取者
   * @returns 对该读取者可见时为真
   */
  has(key: PropertyKey, reader: object): boolean
  /**
   * 为指定读取者认领属性。
   * @param key - 属性名
   * @param reader - 认领者
   * @returns 认领成功时为真
   */
  claim(key: PropertyKey, reader: object): boolean
  /**
   * 按读取者身份读取属性。
   * @param key - 属性名
   * @param reader - 本次读取者
   * @param consume - 是否同时认领
   * @returns 该读取者取得的值
   */
  read(key: PropertyKey, reader: object, consume: boolean): unknown
  /**
   * 读取本层对字段的贡献。
   * @param key - 属性名
   * @param reader - 本次读取者
   * @param consume - 是否同时认领
   * @returns 本层的值和是否继续查找下层
   */
  readContribution(
    key: PropertyKey,
    reader: object,
    consume: boolean,
  ): PropContribution
  /**
   * 列出可用属性。
   * @returns 当前可见的属性名
   */
  keys(): (string | symbol)[]
}

interface DeclarationSource extends PropSource {
  keys: (string | symbol)[]
  /**
   * 查找上层声明。
   * @returns 上层作用域，已到顶层时为 undefined
   */
  upstream(): DeclarationScope | undefined
}

// 只关联视图与其本次传递作用域；不把共享原对象标记成已消费。
const scopes = new WeakMap<object, DeclarationScope>()
/**
 * 检查外部有没有传入这个属性。本层的默认值和控制器写入都不算。
 * @param props - 当前层收到的属性对象
 * @param key - 要查的属性名
 * @returns 输入里声明过该属性时为 true
 */
export function hasPropDeclaration(props: object, key: PropertyKey): boolean {
  return scopes.get(props)?.hasInput(key) ?? key in props
}
/**
 * 找出要在本层解析的属性，避免下一层重复展开。
 * @param key - 输入属性名
 * @returns use 和 shadowProps 返回 true
 */
const isProtocolKey = (key: PropertyKey) =>
  key === 'use' || key === 'shadowProps'

/**
 * 建立本层的声明读取与消费入口。
 * resolvedProps 供内部解释输入；markUsedOnRead 为组件返回按读取记录字段使用权的 Props。
 * @param directProps - 本层直接传入的属性
 * @param options - 字段累加与来源选择规则
 * @returns 本层属性的读取和认领入口
 *
 * @example
 * const parent = createPropsDeclaration({ disabled: true })
 * const props = parent.markUsedOnRead()
 * props.disabled // 本层认领，但不改原对象。
 * const child = createPropsDeclaration<{ disabled?: boolean }>({ shadowProps: props }).markUsedOnRead()
 * child.disabled // undefined；显式传 disabled: props.disabled 可以重新交付。
 * props.disabled // 同一读取者仍能重复读取。
 */
export function createPropsDeclaration<Props extends object>(
  directProps: Props,
  options?: PropsDeclarationOptions,
): PropsDeclaration<Props>
export function createPropsDeclaration<Props extends object>(
  directProps: Props & PropsDeclarationInput<Props>,
  options?: PropsDeclarationOptions,
): PropsDeclaration<Props>
// 合并直接输入、补充属性和插件声明，记录各字段由谁使用
export function createPropsDeclaration<Props extends object>(
  directProps: Props,
  options: PropsDeclarationOptions = {},
): PropsDeclaration<Props> {
  const claims = new Map<PropertyKey, object>()
  // 只记下这次合并是否要停止向下查找，不复制字段值。
  let readStopsLower: Map<PropertyKey, boolean> | undefined
  // 稳定 Source 沿用已有参与者 memo，延迟读取时也能取得最新截断事实。
  let sourceStopsLower: WeakMap<object, () => boolean> | undefined
  // 账本同时充当本层身份，避免再为身份分配一个对象。
  const owner: object = claims
  let reader = owner
  let consuming = false
  let output: object | undefined
  let resolvedProps: Props | undefined
  const accumulation = options.accumulate
  /**
   * 判断同名字段是否要合并累加。
   * @param key - 要合并的字段名
   * @returns 命中累加规则时为 true，未配置时为 false
   */
  const accumulates = (key: PropertyKey) => accumulation?.matches(key) ?? false

  /**
   * 在同步读取期间传递认领者；返回 Source 本身，不求值 Source。
   * @param next - 临时使用的读取者
   * @param action - 在该身份下执行的操作
   * @param consume - 读取是否认领字段
   * @returns 本次操作的原始结果
   * @example
   * withReader(next, action, consume) // 操作结束后恢复原读取者
   */
  const withReader = <Result>(
    next: object,
    action: () => Result,
    consume = false,
  ): Result => {
    const previous = reader
    const previousConsuming = consuming
    reader = next
    consuming = consume
    try {
      return action()
    } finally {
      reader = previous
      consuming = previousConsuming
    }
  }
  /**
   * 检查能否读取字段，不改变归属。
   * @param key - 要读的字段名
   * @param next - 准备读取它的对象
   * @returns 字段还没人认领，或已由这个对象认领时为 true
   */
  const available = (key: PropertyKey, next: object) => {
    const current = claims.get(key)
    return current === undefined || current === next
  }
  /**
   * 确定延后取值时由谁读取字段。
   * @param key - 要读的字段名
   * @returns 优先用认领这个字段的对象，没人认领时用当前读取者
   */
  const fieldReader = (key: PropertyKey) => claims.get(key) ?? reader
  /** 初始化先收齐原始来源；启用输入控制的实例会在核心渲染前换接补充声明。 */
  let useScope: ReturnType<typeof createUseScope> | undefined
  const ownerScope = getOwner()
  // 两次收集共享配置，Promise 在同步接线结束后取得处理过的非消费视图。
  const getUseScope = () => useScope ??= createUseScope(() => output ?? declaration.resolvedProps, ownerScope)
  let sources: DeclarationSource[]
  /**
   * 探测实际来源的字段声明，不认领也不读取字段值。
   * @param key - 要查找的字段
   * @returns 是否存在显式声明
   */
  const hasDeclaredProp = (key: PropertyKey) =>
    key === 'children' || isProtocolKey(key)
      ? sources[0].keys.includes(key as string | symbol)
      : sources.some(source => source.has(key))
  /**
   * 按字段规则取得来源值；是否连带认领上游由当前读取状态决定。
   * @param key - 要读取的字段
   * @param direct - 当前层直接声明
   * @returns 按规则合并后的字段值
   * @example
   * readMergedProp(key, direct) // 按优先级取得字段
   */
  const readMergedProp = (key: PropertyKey, direct?: PropSource) => {
    if (key === 'children' || isProtocolKey(key))
      return hasDeclaredProp(key) ? Reflect.get(directProps, key) : undefined
    const views = sources
    if (accumulates(key)) {
      const selection = accumulation!.collect(key, views, direct)
      const value = accumulation!.merge(selection.values)
      readStopsLower?.set(key, selection.stopsLower)
      return value
    }
    if (direct?.has(key)) return direct.read(key)
    return views.find(source => source.has(key))?.read(key)
  }
  /**
   * 为 Kit 的样式归一等内部接线提供声明形状，不读取字段值。
   */
  let inputKeys: (string | symbol)[] | undefined
  /**
   * 收集并缓存各来源的字段名。换了补充来源后重新收集。
   * @returns 按首次出现的顺序去重后的字段名
   */
  const keys = () => (inputKeys ??= [...new Set(sources.flatMap(source => source.keys))])
  const scope: DeclarationScope = {
    // 查当前输入里有没有声明这个字段，忽略本层输出时补上的字段
    hasInput: key => withReader(owner, () => hasDeclaredProp(key)),
    // 检查当前读取者是否仍能看到字段
    has: (key, next) =>
      available(key, next) &&
      withReader(next, () => (output ? key in output : hasDeclaredProp(key))),
    // 首个读取者认领字段；同一读取者重复访问不再遍历认领链
    claim(key, next) {
      const current = claims.get(key)
      if (current !== undefined) return current === next
      // 认领只快照当前声明是否可用，不将占有关系变成字段值的响应依赖。
      if (!untrack(() => scope.has(key, next))) return false
      claims.set(key, next)
      // 取到 State 时先认领来源，等调用 val 再认领就晚了。
      if (!accumulates(key)) {
        const upstream = withReader(next, () =>
          untrack(() => sources.find(({ has }) => has(key))?.upstream()),
        )
        if (upstream && !isProtocolKey(key)) upstream.claim(key, next)
      }
      return true
    },
    // 内部探测保持非消费状态，跨层转交不将它升级为认领
    read: (key, next, consume) =>
      available(key, next)
        ? withReader(
            next,
            () => (output ? Reflect.get(output, key) : readMergedProp(key)),
            consume,
          )
        : undefined,
    // 传递字段值并告知下层是否停止查找
    readContribution(key, next, consume) {
      ;(readStopsLower ??= new Map()).delete(key)
      const value = scope.read(key, next, consume)
      const sourceStop = isObjectLike(value)
        ? sourceStopsLower?.get(value)
        : undefined
      return {
        value,
        stopsLower: sourceStop
          ? sourceStop()
          : (readStopsLower.get(key) ?? value === undefined),
      }
    },
    // 优先列出处理后的字段，包括内部补上的配置项
    keys: () => (output ? Reflect.ownKeys(output) : keys()),
  }
  /**
   * 接入处理后的补充声明容器，使 Controller 对 shadowProps/use 的修改参与原来源图。
   * 只在核心创建前连接；memo 跟踪补充容器的变化，不读取或认领业务字段。
   * @param props - 补充属性的读取入口
   */
  function connectSupplementalProps(props: object, pluginLayers?: (() => object | undefined)[]): void {
    if (Object.is(props, resolvedProps) || !('shadowProps' in directProps || 'use' in directProps)) return
    sources = createDeclarationSources(directProps, props, fieldReader, () => consuming, getUseScope, !!useScope, pluginLayers)
    inputKeys = undefined
  }
  /**
   * 记录指定视图的字段读取。
   * @param view - 要跟踪的视图
   * @returns 读取时标记字段的视图
   */
  function markUsedOnRead(): Props
  function markUsedOnRead<View extends object>(view: View): View
  // 创建读取时才认领字段的视图
  function markUsedOnRead(view?: object): object {
    output = view
    const componentOwner = options.needsSource ? getOwner() : null
    let fieldSources: Map<PropertyKey, State<unknown>> | undefined
    const result = new Proxy(
      {},
      {
        // 先认领字段，再读取对应来源
        get: (_, key) => {
          scope.claim(key, owner)
          // 来源字段保持稳定身份，完成值在实际消费时才读取声明图。
          if (
            options.needsSource?.(key) &&
            available(key, owner)
          )
            // 原生缓存保留函数节点，避免把创建结果继续当作默认工厂执行。
            return (fieldSources ??= new Map()).getOrInsertComputed(key, () =>
              runWithOwner(componentOwner,
              // 为累加字段选择合并来源，其余字段跟踪当前读取者
              () =>
                accumulates(key)
                  ? createAccumulatedSource(key)
                  : createState(() => scope.read(key, owner, true)),
              ),
            )
          return scope.read(key, owner, true)
        },
        has: (_, key) => scope.has(key, owner),
        ownKeys: () => scope.keys(),
        // 为当前读取者可见的字段提供属性描述
        getOwnPropertyDescriptor: (_, key) =>
          scope.has(key, owner)
            ? { enumerable: true, configurable: true }
            : undefined,
      },
    )
    scopes.set(result, scope)
    return result
  }
  /**
   * 读取合并后的属性。
   * @param key - 属性名
   * @param direct - 可选的首层替代声明
   * @returns 当前生效的属性值
   */
  function read<Key extends keyof Props>(
    key: Key,
    direct?: PropSource,
  ): Props[Key]
  function read(key: PropertyKey, direct?: PropSource): unknown
  // 沿用字段原来的读取者。之前只查看过的字段，读取时仍不认领
  function read(key: PropertyKey, direct?: PropSource): unknown {
    return withReader(
      fieldReader(key),
      () => readMergedProp(key, direct),
      claims.has(key),
    )
  }
  /**
   * 读取时才合并各层的值。已认领的字段会认领参与合并的各项，只查看时不认领。
   * @param key - 可累加字段名
   * @param direct - 本层直接声明
   * @returns 跟随所有参与层更新的来源
   * @example
   * createAccumulatedSource(key, direct) // 读取时才合并各层的值
   */
  function createAccumulatedSource(
    key: PropertyKey,
    direct?: PropSource,
  ): State<unknown> {
    const participating = createMemo(
    // 按当前读取者的认领情况选择累加来源
    () =>
      withReader(
        fieldReader(key),
        () => accumulation!.collect(key, sources, direct),
        claims.has(key),
      ),
    )
    const source = state(() =>
      accumulation!.merge(participating().values),
    )
    sourceStopsLower ??= new WeakMap()
    sourceStopsLower.set(source, () => participating().stopsLower)
    return source
  }
  const declaration: PropsDeclaration<Props> = {
    directProps,
    accumulates,
    connectSupplementalProps,
    createAccumulatedSource,
    /**
     * Kit 需要归一或控制输入时才建立非消费视图，直接 Piv 不分配这层 Proxy。
     * @returns 可复用的非消费属性视图
     * @example
     * declaration.resolvedProps // 取得视图，不认领字段
     */
    get resolvedProps() {
      return (resolvedProps ??= new Proxy({} as Props, {
        get: (_, key) => readMergedProp(key),
        has: (_, key) => hasDeclaredProp(key),
        ownKeys: keys,
        // 查找已声明字段的属性描述
        getOwnPropertyDescriptor: (_, key) =>
          hasDeclaredProp(key)
            ? {
                enumerable: true,
                configurable: true,
                get: () => readMergedProp(key),
              }
            : undefined,
      }))
    },
    markUsedOnRead,
    read,
    claim: (key: PropertyKey) => scope.claim(key, owner),
  }
  sources = createDeclarationSources(directProps, directProps, fieldReader, () => consuming, getUseScope)
  return declaration
}

/**
 * 为终端元素选择输入。只有交接过的上游需要认领；终端不再把自己登记为下一层的声明来源。
 * @param props - 已交接的节点声明
 * @param accumulation - 需要累加的字段及合并方式
 * @returns 最终交给元素的属性
 * @example
 * readTerminalProps(props, accumulation) // 终端只读取交接过来的字段
 */
export function readTerminalProps<Props extends object>(
  props: Props,
  accumulation: PropAccumulation,
): Props {
  if (!scopes.has(props) && !('shadowProps' in props) && !('use' in props)) return props
  /** 让同一元素可重复消费上游，其他元素不能取回已经认领的贡献。 */
  const elementReader = {}
  const terminalProps = {}
  /** 各层按声明优先顺序排列，同一字段的值保持惰性。 */
  let consuming = true
  let useScope: ReturnType<typeof createUseScope> | undefined
  const owner = getOwner()
  // 直接 Piv 借读同一组终端字段，但不替元素认领上游声明。
  const getUseScope = () => useScope ??= createUseScope(() => new Proxy(terminalProps, {
    get(target, key) {
      const previous = consuming
      consuming = false
      try {
        return Reflect.get(target, key)
      } finally {
        consuming = previous
      }
    },
    set: () => false,
  }), owner)
  const sources = createDeclarationSources(props, props, () => elementReader, () => consuming, getUseScope)
  const sourcesByKey = indexTerminalSources(sources)
  /** DOM 终端只消费固定字段，不创建可向下交接的认领账本。 */
  for (const [key, fieldSources] of sourcesByKey) {
    if (!untrack(() => fieldSources.some(source => source.has(key)))) continue
    Object.defineProperty(terminalProps, key, {
      enumerable: true,
      // 按累加规则或来源优先级读取字段
      get() {
        if (accumulation.matches(key))
          return accumulation.merge(accumulation.collect(key, fieldSources).values)
        return fieldSources.find(source => source.has(key))?.read(key)
      },
    })
  }
  return terminalProps as Props
}

/**
 * 在首次渲染中展开已构建 Plugin 与补充声明。每层只登记首次提供的键；
 * 容器交付同形的新记录时，各字段继续从对应来源位置读取当前值。
 * @param directProps - 直接输入
 * @param supplementalProps - 补充的属性声明
 * @param getReader - 取得当前读取者
 * @param isConsuming - 判断读取是否认领字段
 * @param getUseScope - 展开配置函数时取得当前实例的共享引用和位置记录
 * @param reconnect - 受控输入重连时沿用首次收集中的配置
 * @returns 按声明层排列的字段来源
 */
function createDeclarationSources(
  directProps: object,
  supplementalProps: object,
  getReader: (key: PropertyKey) => object,
  isConsuming: () => boolean,
  getUseScope: () => ReturnType<typeof createUseScope>,
  reconnect = false,
  pluginLayers?: (() => object | undefined)[],
): DeclarationSource[] {
  let nextLayer = 0
  /** 高优先级在前，后续单字段读取按此顺序选出贡献者。 */
  const sources: DeclarationSource[] = []
  /**
   * 记录初次遇到的字段并保留当前记录的读取入口。同位置更换记录无需重新发现字段。
   * @param initialProps - 首次声明的属性
   * @param readCurrentProps - 读取当前位置的最新属性
   * @param isDirectSource - 是否为直接输入
   * @example
   * registerSource(initialProps, readCurrentProps, isDirectSource) // 同位置替换记录后仍能读到新值
   */
  function registerSource(
    initialProps: object,
    readCurrentProps: () => object | undefined,
    isDirectSource: boolean,
  ) {
    /** 上层已接管其补充层时，只使用它交付的消费视图。 */
    const initialUpstreamScope = scopes.get(initialProps)
    const declaredKeys = declarationKeys(initialProps, initialUpstreamScope, isDirectSource)
    /**
     * 每次都查当前属性对象，避免替换后还在旧对象上认领字段。
     * @returns 当前对象的声明作用域，尚未登记时为 undefined
     */
    const upstream = () => {
      const currentProps = readCurrentProps()
      return currentProps && scopes.get(currentProps)
    }
    /** 形状查询不求值字段；只有取值才按当前读取者认领。 */
    const source: DeclarationSource = {
      keys: [...declaredKeys],
      upstream,
      has(key) {
        return declaredKeys.has(key as string | symbol) && (upstream()?.has(key, getReader(key)) ?? true)
      },
      // 读取最新声明中的指定字段
      read(key) {
        const currentProps = readCurrentProps()
        if (isDirectSource && key === 'children') return Reflect.get(directProps, key)
        const scope = currentProps && scopes.get(currentProps)
        if (scope) {
          const identity = getReader(key)
          if (isConsuming()) scope.claim(key, identity)
          return scope.read(key, identity, isConsuming())
        }
        return currentProps && Reflect.get(currentProps, key)
      },
    }
    if (initialUpstreamScope) source.readContribution = key => {
      const scope = upstream()
      if (!scope) {
        const value = source.read(key)
        return { value, stopsLower: value === undefined }
      }
      const identity = getReader(key)
      if (isConsuming()) scope.claim(key, identity)
      return scope.readContribution(key, identity, isConsuming())
    }
    sources.push(source)
    if (initialUpstreamScope) return
    if (isDirectSource) registerLayers(supplementalProps, () => supplementalProps)
    else registerLayers(initialProps, readCurrentProps)
  }
  /**
   * 按插件优先、数组后项优先的顺序递归登记补充层，只跟踪首次存在的位置。
   * @param initialContainer - 首次提供补充声明的容器
   * @param readContainer - 读取该位置当前的容器
   * @example
   * registerLayers(initialProps, readCurrentProps) // 同一位置替换后读取新声明
   */
  function registerLayers(initialContainer: object, readContainer: () => object | undefined) {
    for (const kind of ['use', 'shadowProps'] as const) {
      if (!(kind in initialContainer)) continue
      const layer = kind === 'use' ? nextLayer++ : -1
      let expand: ReturnType<typeof createUseScope> | undefined
      /** 每个已登记位置共享同一容器的当前结果，避免重复调用容器 getter。 */
      const readLayers = createMemo(
        // 取得插件贡献或直接补充的声明列表
        () => {
          const value = readContainer() as PropsDeclarationInput | undefined
          if (kind === 'use') {
            const input = val(value?.use)
            if (expand) return expand(layer, input, false)
            const ready = collectPluginDeclarations(input)
            if (ready) return ready
            expand = getUseScope()
            return expand(layer, input, reconnect)
          }
          const shadow = val(value?.shadowProps)
          return Array.isArray(shadow) ? shadow : shadow ? [shadow] : []
        },
      )
      /** 后续添加的位置没有初始字段，不加入这次实例的输入。 */
      const initialLayers = readLayers()
      // Props 逆序查找，控制成员按实际声明顺序登记。共用位置读取器，不重复构建插件。
      for (let index = initialLayers.length - 1; index >= 0; index--) {
        const readLayer = () => readLayers()[index]
        if (kind === 'use' && pluginLayers) pluginLayers.unshift(readLayer)
        registerSource(initialLayers[index], readLayer, false)
      }
    }
  }
  untrack(() => registerSource(directProps, () => directProps, true))
  return sources
}

/**
 * 按字段登记终端来源，子内容及其转换只取自创建元素的一方。
 * @param sources - 按优先级排列的各层来源
 * @returns 可供终端读取的字段及各自的有序来源
 * @example
 * indexTerminalSources(sources).get('title') // 声明过标题的各层
 */
function indexTerminalSources(sources: DeclarationSource[]) {
  /** 固定字段按来源优先顺序登记一次，后续取值仍查询当前来源和消费权。 */
  const sourcesByKey = new Map<PropertyKey, DeclarationSource[]>()
  for (const source of sources) {
    for (const key of source.keys) {
      if (isProtocolKey(key)) continue
      // 原始子值及其转换同属创建元素的一方，补充声明不能接管。
      if ((key === 'children' || key === '_transformChild') && source !== sources[0]) continue
      getOrInsert(sourcesByKey, key, (): DeclarationSource[] => []).push(source)
    }
  }
  return sourcesByKey
}

/**
 * 上游视图只交接已开放的字段，普通对象还要收集业务原型上的声明。
 * @param initialProps - 首次登记的属性对象
 * @param initialUpstreamScope - 此对象已有的上游视图
 * @param isDirectSource - 是否为当前元素的直接输入
 * @returns 当前来源能交付的字段
 * @example
 * declarationKeys(props, scope, false) // 补充层不能交接上游的子内容
 */
function declarationKeys(initialProps: object, initialUpstreamScope: DeclarationScope | undefined, isDirectSource: boolean) {
  /** 本层实际声明的键，同时承接 JavaScript 继承字段。 */
  const declaredKeys = new Set<string | symbol>(
    initialUpstreamScope ? initialUpstreamScope.keys() : Reflect.ownKeys(initialProps),
  )
  if (!initialUpstreamScope) {
    /** 业务原型提供的声明可用，Object 的公共方法不作为组件输入。 */
    let prototype = Object.getPrototypeOf(initialProps)
    while (prototype && prototype !== Object.prototype) {
      for (const key of Reflect.ownKeys(prototype)) declaredKeys.add(key)
      prototype = Object.getPrototypeOf(prototype)
    }
  } else {
    if (!isDirectSource) declaredKeys.delete('children')
    declaredKeys.delete('shadowProps')
    declaredKeys.delete('use')
  }
  return declaredKeys
}

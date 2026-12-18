/**
 * 组织组件的直接声明、shadowProps 与 use，并在读取时认领字段。
 *
 * 首次渲染确定来源位置及各自提供的字段，后续从这些位置按需读取当前值。自动交接传递消费权：先读取者取得声明，同一读取者可重复使用。
 * 下层遵守本接口，不通过展开原始对象恢复已经消费的字段。
 */
import { isObjectLike, type MayArray } from '@edsolater/fnkit'
import { createState, state, val, type Source, type State } from '@/foundation'
import {
  createMemo,
  getOwner,
  runWithOwner,
  untrack,
} from '@/foundation'
import { collectPluginDeclarations } from './plugins'
import type { PluginInput } from '../../plugins/tools/createInactivePlugin'

/** 分别提取联合的每个分支，避免合并后丢失判别字段与值的对应关系。 */
type SupplementalFields<Props> = Props extends unknown
  ? Partial<Omit<Props, 'children' | 'ref' | 'shadowProps' | 'use'>>
  : never

/** 组件共同拥有的补充声明入口，具体字段来自接收层的 Props。 */
export interface PropsDeclarationInput<Props extends object = object> {
  shadowProps?: Source<MayArray<SupplementalFields<Props> & PropsDeclarationInput<Props>> | undefined>
  use?: Source<MayArray<PluginInput> | undefined>
}

/** 单字段的来源保留惰性，普通字段不执行 Source。 */
export interface PropSource {
  has(key: PropertyKey): boolean
  read(key: PropertyKey): unknown
  /** 已处理的上层同时交付输出与原声明是否终止低优先级来源，不能从完成值反推。 */
  readContribution?(key: PropertyKey): PropContribution
}

/** 一份来源的现有输出，以及独立于完成值的声明截断事实。 */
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
  matches(key: PropertyKey): boolean
  collect(
    key: PropertyKey,
    sources: readonly PropSource[],
    direct?: PropSource,
  ): PropSelection
  merge(sources: readonly unknown[]): unknown
}

/** 字段拥有者可以指定累加规则，默认选最高优先级的已声明来源。 */
export interface PropsDeclarationOptions {
  /** 累加字段随实际读取认领来源；普通覆盖字段预先认领实际选中的来源。 */
  accumulate?: PropAccumulation
  /** 核心按字段协议取得稳定的 State，完成值持续跟随当前声明来源。 */
  needsSource?: (key: PropertyKey) => boolean
}

/** 本层供基础设施探测、核心消费和显式交接使用的同一份声明入口。 */
export interface PropsDeclaration<Props extends object> {
  /** 控制设施使用本层直接声明，不以合并结果替代直接贡献。 */
  readonly directProps: Props
  /** 已合并的输入，供设施解释；读取不会开始当前层的字段认领。 */
  readonly resolvedProps: Props
  accumulates(key: PropertyKey): boolean
  /** 核心读取前连接处理后的 shadowProps/use 容器；不读取其它字段，也不建立消费视图。 */
  connectSupplementalProps(props: object): void
  markUsedOnRead(): Props
  markUsedOnRead<View extends object>(view: View): View
  claim(key: PropertyKey): boolean
  /** 输入设施复用当前来源图读取字段，可用本地直接声明替换首层贡献，不改变原输入归属。 */
  read<Key extends keyof Props>(key: Key, direct?: PropSource): Props[Key]
  read(key: PropertyKey, direct?: PropSource): unknown
  /** 为累加字段建立来源，沿当前消费身份选择参与者；实例设施负责缓存视图。 */
  createAccumulatedSource(
    key: PropertyKey,
    direct?: PropSource,
  ): State<unknown>
}

interface DeclarationScope {
  hasInput(key: PropertyKey): boolean
  has(key: PropertyKey, reader: object): boolean
  claim(key: PropertyKey, reader: object): boolean
  read(key: PropertyKey, reader: object, consume: boolean): unknown
  readContribution(
    key: PropertyKey,
    reader: object,
    consume: boolean,
  ): PropContribution
  keys(): (string | symbol)[]
}

interface DeclarationSource extends PropSource {
  keys: (string | symbol)[]
  upstream(): DeclarationScope | undefined
}

// 只关联视图与其本次传递作用域；不把共享原对象标记成已消费。
const scopes = new WeakMap<object, DeclarationScope>()
/**
 * 查询当前层的输入声明，不把本层默认来源或 Controller 写入当成外部声明。
 * 上层交付的视图仍是一份完整输入，沿正常交接协议判断，不穿透它的内部来源。
 */
export function hasPropDeclaration(props: object, key: PropertyKey): boolean {
  return scopes.get(props)?.hasInput(key) ?? key in props
}
/**
 * 解析入口由本层接管，不作为普通字段在层间重复展开。
 */
const isProtocolKey = (key: PropertyKey) =>
  key === 'use' || key === 'shadowProps'

/**
 * 建立本层的声明读取与消费入口。
 * resolvedProps 供内部解释输入；markUsedOnRead 为组件返回按读取记录字段使用权的 Props。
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
export function createPropsDeclaration<Props extends object>(
  directProps: Props,
  options: PropsDeclarationOptions = {},
): PropsDeclaration<Props> {
  const claims = new Map<PropertyKey, object>()
  // 普通读取记录本字段这一次合并的终止事实；不保存第二份字段值。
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
   * 判断字段是否使用拥有者提供的累加规则。
   */
  const accumulates = (key: PropertyKey) => accumulation?.matches(key) ?? false

  /**
   * 在同步读取期间传递认领者；返回 Source 本身，不求值 Source。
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
   * 未认领或由当前读取者持有时可用，不改变认领结果。
   */
  const available = (key: PropertyKey, next: object) => {
    const current = claims.get(key)
    return current === undefined || current === next
  }
  /**
   * 惰性 State 延迟读取原来源时，继续使用最初取得字段的读取者身份。
   */
  const fieldReader = (key: PropertyKey) => claims.get(key) ?? reader
  /** 初始化先收齐原始来源；启用输入控制的实例会在核心渲染前换接补充声明。 */
  let sources = createDeclarationSources(directProps, directProps, fieldReader, () => consuming)
  /**
   * 探测实际来源的字段声明，不认领也不读取字段值。
   */
  const hasDeclaredProp = (key: PropertyKey) =>
    key === 'children' || isProtocolKey(key)
      ? sources[0].keys.includes(key as string | symbol)
      : sources.some(source => source.has(key))
  /**
   * 按字段规则取得来源值；是否连带认领上游由当前读取状态决定。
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
  /** 多个读取者共享这份固定字段名单；每个读取者的消费权单独判断。 */
  const keys = () => (inputKeys ??= [...new Set(sources.flatMap(source => source.keys))])
  const scope: DeclarationScope = {
    /**
     * 当前输入来源决定外部归属，本层输出包装不改变这份声明事实。
     */
    hasInput: key => withReader(owner, () => hasDeclaredProp(key)),
    /**
     * 正常交接只向未失去消费权的读取者报告字段存在。
     */
    has: (key, next) =>
      available(key, next) &&
      withReader(next, () => (output ? key in output : hasDeclaredProp(key))),
    /**
     * 首个读取者认领字段；同一读取者重复访问不再遍历认领链。
     */
    claim(key, next) {
      const current = claims.get(key)
      if (current !== undefined) return current === next
      // 认领只快照当前声明是否可用，不将占有关系变成字段值的响应依赖。
      if (!untrack(() => scope.has(key, next))) return false
      claims.set(key, next)
      // 输入控制 可能只交付惰性 State；先认领所选来源，不能等以后 val 时才决定消费权。
      if (!accumulates(key)) {
        const upstream = withReader(next, () =>
          untrack(() => sources.find(({ has }) => has(key))?.upstream()),
        )
        if (upstream && !isProtocolKey(key)) upstream.claim(key, next)
      }
      return true
    },
    /**
     * 内部探测保持非消费状态，跨层转交不将它升级为认领。
     */
    read: (key, next, consume) =>
      available(key, next)
        ? withReader(
            next,
            () => (output ? Reflect.get(output, key) : readMergedProp(key)),
            consume,
          )
        : undefined,
    /**
     * 保留最终视图的读取模式和转换，只把原声明的截断事实一起交给下层。
     */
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
    /**
     * 交接归一后的声明形状，包含内部建立的配置字段。
     */
    keys: () => (output ? Reflect.ownKeys(output) : keys()),
  }
  /**
   * 接入处理后的补充声明容器，使 Controller 对 shadowProps/use 的修改参与原来源图。
   * 只在核心创建前连接；memo 跟踪补充容器的变化，不读取或认领业务字段。
   */
  function connectSupplementalProps(props: object): void {
    if (Object.is(props, resolvedProps) || !('shadowProps' in directProps || 'use' in directProps)) return
    sources = createDeclarationSources(directProps, props, fieldReader, () => consuming)
    inputKeys = undefined
  }
  /**
   * 为核心包装按读认领的输出；不改变 shadowProps/use 的来源。
   */
  function markUsedOnRead(): Props
  function markUsedOnRead<View extends object>(view: View): View
  function markUsedOnRead(view?: object): object {
    output = view
    const componentOwner = options.needsSource ? getOwner() : null
    let fieldSources: Map<PropertyKey, State<unknown>> | undefined
    const result = new Proxy(
      {},
      {
        get: (_, key) => {
          scope.claim(key, owner)
          // 来源字段保持稳定身份，完成值在实际消费时才读取声明图。
          if (
            options.needsSource?.(key) &&
            available(key, owner)
          )
            // 原生缓存保留函数节点，避免把创建结果继续当作默认工厂执行。
            return (fieldSources ??= new Map()).getOrInsertComputed(key, () =>
              runWithOwner(componentOwner, () =>
                accumulates(key)
                  ? createAccumulatedSource(key)
                  : createState(() => scope.read(key, owner, true)),
              ),
            )
          return scope.read(key, owner, true)
        },
        has: (_, key) => scope.has(key, owner),
        ownKeys: () => scope.keys(),
        getOwnPropertyDescriptor: (_, key) =>
          scope.has(key, owner)
            ? { enumerable: true, configurable: true }
            : undefined,
      },
    )
    scopes.set(result, scope)
    return result
  }
  function read<Key extends keyof Props>(
    key: Key,
    direct?: PropSource,
  ): Props[Key]
  function read(key: PropertyKey, direct?: PropSource): unknown
  /** 延迟读取恢复字段身份，未认领的内部探测不升级为消费。 */
  function read(key: PropertyKey, direct?: PropSource): unknown {
    return withReader(
      fieldReader(key),
      () => readMergedProp(key, direct),
      claims.has(key),
    )
  }
  /**
   * 为匹配累加策略的字段建立惰性来源；已有消费身份继续认领参与者，内部借读不升级为消费。
   */
  function createAccumulatedSource(
    key: PropertyKey,
    direct?: PropSource,
  ): State<unknown> {
    const participating = createMemo(() =>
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
  return {
    directProps,
    accumulates,
    connectSupplementalProps,
    createAccumulatedSource,
    /**
     * Kit 需要归一或控制输入时才建立非消费视图，直接 Piv 不分配这层 Proxy。
     */
    get resolvedProps() {
      return (resolvedProps ??= new Proxy({} as Props, {
        get: (_, key) => readMergedProp(key),
        has: (_, key) => hasDeclaredProp(key),
        ownKeys: keys,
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
}

/**
 * 为终端元素选择输入。只有交接过的上游需要认领；终端不再把自己登记为下一层的声明来源。
 */
export function readTerminalProps<Props extends object>(
  props: Props,
  accumulation: PropAccumulation,
): Props {
  if (!scopes.has(props) && !('shadowProps' in props) && !('use' in props)) return props
  /** 让同一元素可重复消费上游，其他元素不能取回已经认领的贡献。 */
  const elementReader = {}
  /** 各层按声明优先顺序排列，同一字段的值保持惰性。 */
  const sources = createDeclarationSources(props, props, () => elementReader, () => true)
  /** 固定字段按来源优先顺序登记一次，后续取值仍查询当前来源和消费权。 */
  const sourcesByKey = new Map<PropertyKey, DeclarationSource[]>()
  for (const source of sources) {
    for (const key of source.keys) {
      if (isProtocolKey(key)) continue
      // 原始子值及其转换同属创建元素的一方，补充声明不能接管。
      if ((key === 'children' || key === '_transformChild') && source !== sources[0]) continue
      const fieldSources = sourcesByKey.get(key)
      if (fieldSources) fieldSources.push(source)
      else sourcesByKey.set(key, [source])
    }
  }
  /** DOM 终端只消费固定字段，不创建可向下交接的认领账本。 */
  const terminalProps = {}
  for (const [key, fieldSources] of sourcesByKey) {
    if (!untrack(() => fieldSources.some(source => source.has(key)))) continue
    Object.defineProperty(terminalProps, key, {
      enumerable: true,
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
 */
function createDeclarationSources(
  directProps: object,
  supplementalProps: object,
  getReader: (key: PropertyKey) => object,
  isConsuming: () => boolean,
): DeclarationSource[] {
  /** 高优先级在前，后续单字段读取按此顺序选出贡献者。 */
  const sources: DeclarationSource[] = []
  /**
   * 记录初次遇到的字段并保留当前记录的读取入口。同位置更换记录无需重新发现字段。
   */
  function registerSource(
    initialProps: object,
    readCurrentProps: () => object | undefined,
    isDirectSource: boolean,
  ) {
    /** 上层已接管其补充层时，只使用它交付的消费视图。 */
    const initialUpstreamScope = scopes.get(initialProps)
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
    }
    if (initialUpstreamScope) {
      if (!isDirectSource) declaredKeys.delete('children')
      declaredKeys.delete('shadowProps')
      declaredKeys.delete('use')
    }
    /** 同一来源位置可以交付新的已处理视图，认领须落在当前视图上。 */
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
    /** Plugin 高于普通补充声明，数组后项在前。只递归初次存在的位置。 */
    const readContainer = isDirectSource ? () => supplementalProps : readCurrentProps
    /** 只展开首次存在的声明入口。 */
    const initialContainer = isDirectSource ? supplementalProps : initialProps
    for (const kind of ['use', 'shadowProps'] as const) {
      if (!(kind in initialContainer)) continue
      /** 每个已登记位置共享同一容器的当前结果，避免重复调用容器 getter。 */
      const readLayers = createMemo(() => {
        const value = readContainer() as PropsDeclarationInput | undefined
        if (kind === 'use') return collectPluginDeclarations(val(value?.use))
        const shadow = val(value?.shadowProps)
        return Array.isArray(shadow) ? shadow : shadow ? [shadow] : []
      })
      /** 后续添加的位置没有初始字段，不加入这次实例的输入。 */
      const initialLayers = readLayers()
      for (let index = initialLayers.length - 1; index >= 0; index--)
        registerSource(initialLayers[index], () => readLayers()[index], false)
    }
  }
  untrack(() => registerSource(directProps, () => directProps, true))
  return sources
}

/**
 * Kit 的祖先上下文。
 *
 * 按组件定义查找实例，也支持按名称或属性查询手工共享的数据。
 *
 * 后代沿组件树取得所属实例或共享数据，查找范围由 UIKitRoot 隔离。
 */
import type { AnyRecord, ID, MayArray } from '@edsolater/fnkit'
import { capturePosition, createComponent, createContext, onCleanup, useContext, type Source, type JSX } from '@/foundation'
import type { ComponentIdentity, InstanceController, UnspecifiedKitController } from './controller'
import type { NestingLevelState } from './nestingLevel'

/** 手工共享数据的上下文节点。应用根只划定查找边界。 */
export type KitContextNode =
  | { isRoot: true }
  | {
      isRoot: false
      name: string
      parent: KitContextNode
      payloads: AnyRecord
    }

/** UIKitRoot 提供应用根节点；底层缺少提供者时沿用原生 Context 错误。 */
export const KitContextRoot = createContext<KitContextNode>()

/** Kit 按组件定义提供的实例能力。 */
export interface KitInstanceContext<Controller> {
  /** 与组件 ref 和通用函数式子内容取得的是同一个实例对象。 */
  readonly controller: Controller
}

/** 实例上下文在祖先链上的位置。 */
export type KitInstanceNode = KitInstanceContext<unknown> & NestingLevelState & {
  component: ComponentIdentity
  parent: KitInstanceNode | null
  children: Set<KitInstanceNode>
  /**
   * 读取实例在当前组件组合中的位置。
   * @returns 从外到内的位置序列，列表项使用重排后的下标
   */
  position: () => number[]
  name: string
  /** 保留直接声明的来源，寻址时再读取最新值。 */
  readonly input: { name?: Source<string | undefined>; id?: Source<MayArray<ID> | undefined> }
}

/** 当前应用的实例入口，随 UIKitRoot 的生命周期建立和释放。 */
export let applicationRoot: KitInstanceNode | undefined

/** 独立 Kit 也可建立实例链，手工共享数据仍沿自己的根查询。 */
const KitInstanceScope = createContext<KitInstanceNode | null>(null)

/**
 * 查找当前作用域的 Kit 实例。
 * @returns 当前实例节点，作用域外为 null
 */
export function useKitInstance(): KitInstanceNode | null {
  return useContext(KitInstanceScope)
}

/**
 * 在实例及子内容渲染时提供 Controller，使后代能按组件定义查找它。
 * 作为应用根使用时，两种祖先查询都从当前实例重新开始。
 * @param component - 当前组件定义
 * @param controller - 后代可查找的控制器
 * @param render - 创建本实例内容
 * @param arg4 - 组件定义名、根标识和最大嵌套层数
 * @param input - 本次实例直接声明的名称和 ID
 * @returns 实例作用域内的渲染结果
 * @example
 * provideKitInstanceContext(component, controller, render, { name: 'Card' }, {}) // 后代能按组件查找控制器
 */
export function provideKitInstanceContext(
  component: ComponentIdentity,
  controller: unknown,
  render: () => JSX.Element,
  { name, contextRoot, maxNestingLevel }: { name: string; contextRoot?: true; maxNestingLevel?: number },
  input: KitInstanceNode['input'],
): JSX.Element {
  if (contextRoot && applicationRoot) throw new Error('只能挂载一个 UIKitRoot')
  const parent = contextRoot ? null : useKitInstance()
  const instance: KitInstanceNode = {
    name, component, controller, parent, maxNestingLevel,
    children: new Set(),
    position: capturePosition(),
    input,
  }
  if (contextRoot) {
    applicationRoot = instance
    onCleanup(() => { applicationRoot = undefined })
  } else if (parent) {
    parent.children.add(instance)
    onCleanup(() => parent.children.delete(instance))
  }

  /**
   * 在当前应用范围内渲染实例，使子内容能够读取它的 Context。
   * @returns 可读取当前上下文的实例内容
   */
  const renderWithinInstance = () => createComponent(KitInstanceScope, {
    value: instance,
    get children() { return render() },
  })
  if (!contextRoot) return renderWithinInstance()
  return createComponent(KitContextRoot, {
    value: { isRoot: true },
    get children() { return renderWithinInstance() },
  })
}

/**
 * 在已建立的手工上下文范围内共享 `payloads`，供后代按名称或属性读取。
 * 必须位于 `KitContextRoot` 或另一个手工 `KitContext` 下。
 * @param props - 要提供的数据和子内容
 * @returns 共享这组数据的子树
 * @example
 * <KitContext name="settings" payloads={payloads}>{children}</KitContext> // 后代可读取共享数据
 */
export const KitContext = (props: {
  children?: any
  name: string
  payloads: AnyRecord
}) => {
  const parent = useContext(KitContextRoot)
  const node: KitContextNode = {
    isRoot: false,
    name: props.name,
    parent,
    payloads: props.payloads,
  }
  return <KitContextRoot value={node}>{props.children}</KitContextRoot>
}

/**
 * 读取当前可见范围内最近的 Kit 实例上下文，未找到时返回 undefined。
 * 传入普通组件定义可推导具体 Controller，泛型组件按定义查询时只提供基础类型。
 * @param component - 限定要查找的组件
 * @param query - 按组件名 target 或数据键 payloadKey 查找共享数据
 * @returns 传 query 时返回共享数据，否则返回实例上下文。找不到时为 undefined
 */
export function useKitContext(): KitInstanceContext<UnspecifiedKitController> | undefined
/**
 * 在当前可见范围内按组件定义读取最近的实例上下文，未找到时返回 undefined。
 */
export function useKitContext<Component extends ComponentIdentity>(
  component: Component,
): KitInstanceContext<InstanceController<Component>> | undefined
/**
 * 按名称或属性读取最近匹配的手工 `payloads`，未找到时返回 undefined。
 * 手工查询需要 `KitContextRoot`。
 */
export function useKitContext<Payloads = AnyRecord>(
  query: { target: string } | { payloadKey: string },
): Payloads | undefined
// 从当前作用域查找组件上下文或共享数据
export function useKitContext(
  query?: ComponentIdentity | { target: string } | { payloadKey: string },
): unknown {
  if (query === undefined) return useKitInstance() ?? undefined
  if (typeof query === 'function') {
    for (let node = useKitInstance(); node; node = node.parent) {
      if (node.component === query) return node
    }
    return undefined
  }
  let node = useContext(KitContextRoot)
  while (!node.isRoot) {
    if ('target' in query ? node.name === query.target : query.payloadKey in node.payloads) {
      return node.payloads
    }
    node = node.parent
  }
}

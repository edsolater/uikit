/**
 * Kit 的祖先上下文。
 *
 * 按组件定义查找实例，也支持按名称或属性查询手工共享的数据。
 *
 * 后代沿组件树取得所属实例或共享数据，查找范围由 UIKitRoot 隔离。
 */
import type { AnyRecord } from '@edsolater/fnkit'
import { createComponent, createContext, useContext, type JSX } from '@/foundation'
import type { KitController } from '../tools/kit'

/** 手工共享数据的上下文节点。应用根只划定查找边界。 */
export type KitContextNode =
  | { isRoot: true }
  | {
      isRoot: false
      name: string
      parent: KitContextNode
      payloads: AnyRecord
    }

/** UIKitRoot 为每个实例提供独立根节点；底层缺少提供者时沿用原生 Context 错误。 */
export const KitContextRoot = createContext<KitContextNode>()

/** 组件函数本身用于比较定义身份。 */
type ComponentIdentity = (...args: never[]) => unknown

/** 可据其公开实例集合推导 Controller 类型的 Kit 定义。 */
type KitDefinition = ComponentIdentity & {
  controllers: ReadonlyArray<unknown>
}

/** 由同定义祖先推导，或显式指定当前层级。 */
export type NestingLevel<Explicit extends number = number> = 'auto' | Explicit

/** 未指定组件定义时只知道实例提供字段访问入口，具体字段由组件定义确定。 */
type UnspecifiedKitController = KitController<{ props: object; propDefinition: {} }>

/** Kit 按组件定义提供的实例能力。 */
export interface KitInstanceContext<Controller> {
  /** 与组件 ref 和通用函数式子内容取得的是同一个实例对象。 */
  readonly controller: Controller
}

/** 实例上下文在祖先链上的位置。 */
type KitInstanceNode = KitInstanceContext<unknown> & {
  component: ComponentIdentity
  parent: KitInstanceNode | null
  maxNestingLevel?: number
  nestingLevel?: number
}

/** 独立 Kit 也可建立实例链，手工共享数据仍沿自己的根查询。 */
const KitInstanceScope = createContext<KitInstanceNode | null>(null)

/**
 * 在实例及子内容渲染时提供 Controller，使后代能按组件定义查找它。
 * 作为应用根使用时，两种祖先查询都从当前实例重新开始。
 */
export function provideKitInstanceContext(
  component: ComponentIdentity,
  controller: unknown,
  render: () => JSX.Element,
  { contextRoot, maxNestingLevel }: { contextRoot?: true; maxNestingLevel?: number },
): JSX.Element {
  const parent = contextRoot ? null : useContext(KitInstanceScope)
  const instance: KitInstanceNode = { component, controller, parent, maxNestingLevel }
  /**
   * 在当前应用范围内渲染实例，使子内容能够读取它的 Context。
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

/** 在同定义的 Kit 核心中读取并登记最终层级，供后代自动推导。 */
export function useNestingLevel(component: KitDefinition, level: NestingLevel = 'auto'): number {
  const current = useContext(KitInstanceScope)
  if (current?.component !== component) {
    throw new Error('useNestingLevel 必须在传入的 Kit 组件自身的渲染中调用。')
  }

  const resolvedLevel = level === 'auto' ? nextNestingLevel(current) : level
  current.nestingLevel = Math.min(resolvedLevel, current.maxNestingLevel ?? Infinity)
  return current.nestingLevel
}

/** 从当前实例的父级开始，只查询已经登记的同定义祖先。 */
function nextNestingLevel(current: KitInstanceNode): number {
  for (let node = current.parent; node; node = node.parent) {
    if (node.component === current.component && node.nestingLevel !== undefined) {
      return node.nestingLevel + 1
    }
  }
  return 1
}

/**
 * 在已建立的手工上下文范围内共享 `payloads`，供后代按名称或属性读取。
 * 必须位于 `KitContextRoot` 或另一个手工 `KitContext` 下。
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
 * 需要具体组件的 Controller 类型时，传入组件定义。
 */
export function useKitContext(): KitInstanceContext<UnspecifiedKitController> | undefined
/**
 * 在当前可见范围内按组件定义读取最近的实例上下文，未找到时返回 undefined。
 */
export function useKitContext<Component extends KitDefinition>(
  component: Component,
): KitInstanceContext<Component['controllers'][number]> | undefined
/**
 * 按名称或属性读取最近匹配的手工 `payloads`，未找到时返回 undefined。
 * 手工查询需要 `KitContextRoot`。
 */
export function useKitContext<Payloads = AnyRecord>(
  query: { target: string } | { payloadKey: string },
): Payloads | undefined
export function useKitContext(
  query?: KitDefinition | { target: string } | { payloadKey: string },
): unknown {
  if (query === undefined) return useContext(KitInstanceScope) ?? undefined
  if (typeof query === 'function') {
    for (let node = useContext(KitInstanceScope); node; node = node.parent) {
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

/**
 * 读取最近的 Kit 实例的 Controller，未找到时返回 undefined。
 * 需要组件特有的成员或字段类型时，传入组件定义。
 */
export function useController(): UnspecifiedKitController | undefined
/**
 * 读取当前可见范围内最近的同定义实例的 Controller，未找到时返回 undefined。
 * 返回对象与该实例的 ref 和通用函数式子内容取得的是同一个对象。
 */
export function useController<Component extends KitDefinition>(
  component: Component,
): Component['controllers'][number] | undefined
export function useController(component?: KitDefinition): unknown {
  return (component === undefined ? useKitContext() : useKitContext(component))?.controller
}

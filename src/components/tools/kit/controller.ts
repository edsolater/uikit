import type { KitController } from './kit'
import { useKitContext } from './kitContext'
import type { KitDefinition, KitRegistryOf } from './controllerRegistry'

/** 未指定组件定义时只知道实例提供字段访问入口，具体字段由组件定义确定。 */
export type UnspecifiedKitController = KitController<{ props: object; propDefinition: {} }>

/**
 * 读取最近的 Kit 实例的 Controller，未找到时返回 undefined。
 * 传入普通组件定义可推导具体 Controller，泛型组件按定义查询时只提供基础类型。
 */
export function useController(): UnspecifiedKitController | undefined
/**
 * 读取当前可见范围内最近的同定义实例的 Controller，未找到时返回 undefined。
 * 返回对象与该实例的 ref 和通用函数式子内容取得的是同一个对象。
 */
export function useController<Component extends KitDefinition>(
  component: Component,
): KitRegistryOf<Component>[number] | undefined
export function useController(component?: KitDefinition): unknown {
  return (component === undefined ? useKitContext() : useKitContext(component))?.controller
}

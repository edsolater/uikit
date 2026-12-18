import type { TypeEquals } from '@edsolater/fnkit'
import type { KitController, KitRefController } from './kit'
import { useKitContext } from './kitContext'

/**
 * 组件原函数同时标识实例所属的定义。
 * @param args - 传给组件的参数
 * @returns 组件的渲染结果
 */
export type ComponentIdentity = (...args: never[]) => unknown

/** 未指定组件定义时只知道实例提供字段访问入口，具体字段由组件定义确定。 */
export type UnspecifiedKitController = KitController<{ props: object }>

/**
 * 具体签名从 ref 取得实例类型。展开泛型函数会丢失实参关联，
 * 此时查询整个定义只能得到基础能力，具体实例仍由调用处的 ref 推断。
 */
export type InstanceController<Component extends ComponentIdentity> =
  TypeEquals<Component, (...args: Parameters<Component>) => ReturnType<Component>> extends true
    ? KitRefController<Parameters<Component>[0]>
    : UnspecifiedKitController

/**
 * 读取最近的 Kit 实例的 Controller，未找到时返回 undefined。
 * 传入普通组件定义可推导具体 Controller，泛型组件按定义查询时只提供基础类型。
 * @param component - 限定组件定义，省略时查找最近的实例
 * @returns 匹配实例的控制器，找不到时为 undefined
 */
export function useController(): UnspecifiedKitController | undefined
/**
 * 读取当前可见范围内最近的同定义实例的 Controller，未找到时返回 undefined。
 * 返回对象与该实例的 ref 和通用函数式子内容取得的是同一个对象。
 */
export function useController<Component extends ComponentIdentity>(
  component: Component,
): InstanceController<Component> | undefined
export function useController(component?: ComponentIdentity): unknown {
  return (component === undefined ? useKitContext() : useKitContext(component))?.controller
}

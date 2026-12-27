/**
 * Kit 组件定义的实例集合。
 *
 * 按定义提供实时批量访问，管理 Controller 登记和注销。
 *
 * 调用方可用原组件函数取得集合，组件函数只承担渲染入口职责。
 */
import {
  createVirtualBatchAccessor,
  type VirtualBatchAccessor,
} from '@edsolater/fnkit'
import type { ComponentIdentity, InstanceController } from './controller'

import type { DeclaredMembers } from './kit'

/** 以组件定义为弱键，记录各定义的实时集合。 */
const componentRegistries = new WeakMap<ComponentIdentity, unknown[]>()

/** 单个实例可使用动态成员，批量入口只提供各实例共同声明的字段。 */
type ControllerList<T> = T[] & Omit<VirtualBatchAccessor<DeclaredMembers<T>>, keyof T[]>

/**
 * 取得由 kit 创建的组件定义对应的实时集合。
 * 集合包含当前已登记的存活实例。
 * @param component - 由 kit 创建的组件定义
 * @returns 已登记的控制器集合，实例卸载时自动移除
 */
export function getControllers<Component extends ComponentIdentity>(
  component: Component,
): ControllerList<InstanceController<Component>> {
  return componentRegistries.get(component) as ControllerList<InstanceController<Component>>
}

/**
 * 创建独立的 Controller 集合，供 Kit 组件定义关联并逐个登记实例。
 * @param component - 要区分的组件定义
 * @returns 实例登记入口，Kit 只登记创建时提供 ref 或通用函数式 children 的实例
 */
export function createControllerRegistry<Controller>(component: ComponentIdentity) {
  const controllers = new Set<Controller>()
  componentRegistries.set(component, createVirtualBatchAccessor(controllers))

  /** 登记当前实例，返回卸载时的注销动作。 */
  return function register(controller: Controller) {
    controllers.add(controller)
    return () => {
      controllers.delete(controller)
    }
  }
}

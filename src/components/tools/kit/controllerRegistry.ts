/**
 * Kit 组件定义的实例集合。
 *
 * 按定义提供实时批量访问，管理 Controller 登记、注销和样式 Token。
 *
 * 调用方可用原组件函数取得集合，组件函数只承担渲染入口职责。
 */
import {
  createVirtualBatchAccessor,
  type VirtualBatchAccessor,
} from '@edsolater/fnkit'
import type { UnspecifiedKitController } from './controller'
import type { Token } from '@/style-system'

/** 实例集合的成员协议与可选样式 Token 集合。 */
export interface ControllerRegistryConfig {
  controller: unknown
  $styleTokens?: unknown
}

/** Token 声明按原条件分配；undefined 分支不声明 style 命名空间。 */
type ControllerRegistryStyle<StyleTokens> = StyleTokens extends undefined
  ? {}
  : { style: StyleTokens }

/** 根 style 专用于原 Token 命名空间；未声明 $styleTokens 时不增加该入口。 */
export type ControllerRegistry<Config extends ControllerRegistryConfig> = Omit<
  VirtualBatchAccessor<Config['controller']>,
  'style'
> &
  ControllerRegistryStyle<
    '$styleTokens' extends keyof Config ? Config['$styleTokens'] : undefined
  >

/** 组件定义的集合类型只用于推导，无需写到函数上。 */
declare const kitRegistryType: unique symbol

/** 组件定义与它的批量访问类型的关联。 */
export type KitRegistryBinding<Registry extends unknown[]> = {
  /** 普通组件使用自身的 Controller，泛型组件提供基础访问入口。 */
  [kitRegistryType]: Registry
}

/** 以原函数识别组件定义。 */
export type ComponentIdentity = (...args: never[]) => unknown

/** 由 kit 创建并关联了实例集合的组件定义。 */
export type KitDefinition = ComponentIdentity

/** 组件定义声明的具体批量访问类型。 */
export type KitRegistryOf<Component extends KitDefinition> =
  Component extends KitRegistryBinding<unknown[]>
    ? Component[typeof kitRegistryType]
    : ControllerRegistry<{ controller: UnspecifiedKitController }>

/** 以组件定义为弱键，记录各定义的实时集合。 */
const componentRegistries = new WeakMap<ComponentIdentity, unknown[]>()

/**
 * 取得由 kit 创建的组件定义对应的实时集合。
 * 集合包含当前已登记的存活实例，定义声明的 Token 可通过集合的 style 读取。
 */
export function getControllers<Component extends KitDefinition>(
  component: Component,
): KitRegistryOf<Component> {
  return componentRegistries.get(component) as KitRegistryOf<Component>
}

/**
 * 创建独立的 Controller 集合，供 Kit 组件定义关联并逐个登记实例。
 */
export function createControllerRegistry<
  Controller,
  Style extends Record<string, Token> | undefined = undefined,
>() {
  /** 当前已登记的存活实例。 */
  const controllers = new Set<Controller>()
  /** 保持同一集合身份，批量操作按访问器规则读取当前成员。 */
  const accessor = createVirtualBatchAccessor(controllers) as ControllerRegistry<{
    controller: Controller
    $styleTokens: Style
  }>

  return {
    /**
     * 关联组件原函数，使渲染、上下文查询和集合查询使用同一组件身份。
     */
    bindTo<Component extends ComponentIdentity>(
      component: Component,
    ): Component & KitRegistryBinding<typeof accessor> {
      componentRegistries.set(component, accessor)
      return component as Component & KitRegistryBinding<typeof accessor>
    },
    /**
     * 将原样式 Token 集合登记到同一访问入口。
     */
    addStyleTokens(styleTokens: NonNullable<Style>): void {
      Reflect.set(accessor, 'style', styleTokens)
    },
    /**
     * 登记当前实例，返回可供其卸载时注销的动作。
     */
    register(controller: Controller) {
      controllers.add(controller)
      return () => {
        controllers.delete(controller)
      }
    },
  }
}

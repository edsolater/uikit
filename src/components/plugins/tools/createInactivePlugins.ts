/**
 * Plugin 组合的定义与实例创建。
 *
 * 按访问字段组织具名插件定义；返回可调用组合。每次组合调用创建一份内部共享身份，
 * 逐项委托单元构造，统一返回角色能力结果与对应 Controller 的集合。
 *
 * 组合定义可放模块顶层，在组件作用域内用 configPlugin 一次配置全部角色。
 */
import {
  createInactivePlugin,
  type PluginCoreContext,
  type PluginResult,
} from './createInactivePlugin'
import { map } from '@edsolater/fnkit'

/** 字段名供调用者访问角色，name 是插件交给 DOM 的身份。 */
type RoleDefinition = {
  name: string
  /**
   * 创建角色的控制器。
   * @param context - 当前角色的配置和属性入口
   * @returns 该角色的控制器
   */
  pluginCore: (context: PluginCoreContext<any>) => object
}

type OptionsOf<Role extends RoleDefinition> = Parameters<Role['pluginCore']> extends []
  ? Record<string, never>
  : Parameters<Role['pluginCore']>[0]['pluginOptions']
type MembersOf<Role extends RoleDefinition> = ReturnType<Role['pluginCore']>

/** 按角色汇集各自完整的 Controller。 */
type ControllersOf<Definitions extends Record<string, RoleDefinition>> = {
  [Name in keyof Definitions]: MembersOf<Definitions[Name]>
}

/** 每个角色对应的配置；必填字段保持必填。 */
export type PluginsOptions<Definitions extends Record<string, RoleDefinition>> =
  {
    [
      Name in keyof Definitions as {} extends OptionsOf<Definitions[Name]>
        ? never
        : Name
    ]: OptionsOf<Definitions[Name]>
  } & {
    [
      Name in keyof Definitions as {} extends OptionsOf<Definitions[Name]>
        ? Name
        : never
    ]?: OptionsOf<Definitions[Name]>
  }

/** 全部角色都可缺省时组合调用允许无参数。 */
type PluginsCallParameters<Definitions extends Record<string, RoleDefinition>> =
  {} extends PluginsOptions<Definitions>
    ? [pluginOptions?: PluginsOptions<Definitions>]
    : [pluginOptions: PluginsOptions<Definitions>]

/**
 * 组合调用功能；plugins 保留完整角色结果，controller 引用各端原 Controller。
 * @param options - 各个角色的调用选项
 * @returns 各角色的插件和组合控制器
 */
export type InactivePlugins<
  Definitions extends Record<string, RoleDefinition>,
  Extra extends object = {},
> = (...options: PluginsCallParameters<Definitions>) => {
  plugins: {
    [Name in keyof Definitions]: PluginResult<MembersOf<Definitions[Name]>>
  }
  controller: ControllersOf<Definitions> & Extra
}

/**
 * 按角色组织单元算法，返回可在组件内调用的组合入口。
 * 每次组合调用创建共享身份，并返回角色能力结果与完整 Controller 集合。
 * 共享身份不返回给调用者，也不加入公开 Options；角色按单元流程构建。
 * plugins.role 可交给 use，controller.role 引用该角色原 Controller。
 * 第二参数的 controller 回调在角色汇集后追加组合快捷入口，不改变角色构建。
 * 角色字段保持原名，具名保存各角色 Plugin 时使用下划线后缀。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const dragAndDrop = createInactivePlugins({
 *   draggable: { name: 'draggable', pluginCore: draggablePluginCore },
 *   droppable: { name: 'droppable', pluginCore: droppablePluginCore },
 * })
 * const { plugins: { draggable: { plugin: draggable_ } } } = configPlugin(dragAndDrop, {
 *   draggable: { payload: item }, droppable: { onDrop: receive },
 * })
 * const view = <Card use={draggable_}>拖动材料</Card>
 * @param buildTimeDefinitions - 各角色的插件定义
 * @param options - 分组配置和控制器组合规则
 * @returns 按角色构建整组插件的函数
 */
export function createInactivePlugins<
  const Definitions extends Record<string, RoleDefinition>,
  Extra extends object = {},
>(
  buildTimeDefinitions: Definitions & {
    [Name in keyof Definitions]: OptionsOf<Definitions[Name]> extends object
      ? unknown
      : never
  },
  options?: {
    /**
     * 全部角色构建完成后，提供引用现有状态和方法的组合快捷入口。
     * @param controllers - 各角色已创建的控制器
     * @returns 对外提供的快捷成员
     */
    controller?: (controllers: ControllersOf<Definitions>) => Extra
  },
): InactivePlugins<Definitions, Extra> {
  return ((pluginOptions: Record<string, object | undefined> = {}) => {
    // 只属于这一次组合调用，不返回给调用者。
    const id = {}
    const plugins_ = map(buildTimeDefinitions,
    // 为每个角色创建插件并传入该角色的配置
    ({ name, pluginCore }, role) => {
      const inactivePlugin = createInactivePlugin({
        name,
        // 将组合插件的身份传给角色
        pluginCore(context: PluginCoreContext<object>) {
          context.id = id
          return pluginCore(context)
        },
      })
      return inactivePlugin(pluginOptions[role])
    })
    const controller = map(
      plugins_,
      role => role.controller,
    ) as ControllersOf<Definitions>
    return {
      plugins: plugins_,
      controller: { ...controller, ...options?.controller?.(controller) },
    }
  }) as unknown as InactivePlugins<Definitions, Extra>
}

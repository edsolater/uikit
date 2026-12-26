/**
 * 组件和插件内部共用的显式配置入口。
 *
 * 每次配置只调用一次工厂，立即取得插件和控制器。
 *
 * 配置和接入可以分开，模板先取得控制器，再通过 JSX 的 use 把插件交给宿主。
 */
import type { PluginResult } from './createInactivePlugin'

/**
 * 配置单个插件或一组角色，保留工厂的参数要求和控制器类型。
 * @param factory - 要配置的插件工厂
 * @param options - 工厂接受的配置
 * @returns 单个插件或各角色的插件集合，以及对应的控制器
 * @example
 * const { plugin: flowArea_, controller } = configPlugin(flowArea)
 * // 容器通过 use 接入 flowArea_，模板从 controller.groups 读取分组。
 * const { plugins: popover_ } = configPlugin(popover)
 * // 将 popover_.trigger 和 popover_.body 分别交给触发端和正文端的 use。
 */
export function configPlugin<
  Args extends unknown[],
  Result extends PluginResult<object> | { plugins: Record<string, PluginResult<object>>; controller: object },
>(
  factory: (...args: Args) => Result,
  // 逐项提供配置对象的嵌套补全，同时保留泛型插件从实参推导成员类型的能力。
  ...options: { [Index in keyof Args]: Args[Index] }
): Result {
  return factory(...options)
}

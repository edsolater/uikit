import type { PluginResult } from './createInactivePlugin'

/**
 * 在当前模板作用域创建插件，原样保留工厂的配置要求和控制器类型。
 * @param factory - 要使用的插件工厂
 * @param options - 工厂接受的配置
 * @returns 本次调用独有的插件和控制器
 * @example
 * const { plugin: letFlowArea, controller } = usePlugin(flowArea)
 * // 容器通过 use 接入 letFlowArea，模板从 controller.groups 读取分组。
 */
export function usePlugin<Args extends unknown[], Result extends PluginResult<object>>(
  factory: (...args: Args) => Result,
  ...options: Args
): Result {
  return factory(...options)
}

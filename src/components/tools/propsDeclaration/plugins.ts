/**
 * 展开 use 的函数和数组。每个宿主共享一个最终 Props 的 Promise 代理。
 * 已配置的 Plugin 直接提交声明，函数只在自己的位置构建能力。
 */
import { isFunction, toPromiseResultProxy } from '@edsolater/fnkit'
import { createRenderEffect, createRoot, type getOwner, runWithOwner, state, val } from '@/foundation'
import { getHostMembers, readPlugin, type PluginInput } from '../../plugins/tools/createInactivePlugin'

/**
 * 配置时可先传字段来源，await props 则取得本层最终的非消费视图。
 * 保留宿主字段提示，允许按目标插件的契约借用宽类型中的单个动作。
 */
type UseProps<Props extends object> = PromiseLike<Readonly<Record<string, unknown>>> &
  { readonly [Key in keyof Props]?: any } & { readonly [key: string]: any }

/** 同步展开配置函数和数组，字段就绪不影响本次声明的形状。 */
export type UseInput<Props extends object = object> =
  | PluginInput
  | ((props: UseProps<Props>) => UseInput<Props>)
  | readonly UseInput<Props>[]

/** 配置位置持有自己的作用域，换掉这个位置时立即释放旧订阅。 */
type Configuration = {
  factory: (props: UseProps<object>) => UseInput
  result: UseInput
  dispose: () => void
}

/**
 * 第一次遇到配置函数才创建。Kit 重连补充来源时，同一声明位置沿用原有配置。
 * @param readProps - 收集完成后取得本层最终 Props，不认领字段
 * @param owner - 宿主作用域，让各次配置在替换或宿主卸载时清理
 * @example
 * // props 是 Promise 代理，可以先交付字段，不能在此同步判断字段值。
 * // use={props => shortcut({ key: 'ctrl+s', action: props.onClick })}
 */
export function createUseScope(readProps: () => object, owner: ReturnType<typeof getOwner>) {
  // 只等待根视图一次。字段由 State 持续读取，避免把首次兑现的函数固定成快照。
  const createProps = () => new Proxy(toPromiseResultProxy(
    () => Promise.resolve().then(readProps),
    { whenCompute: 'on-consume' },
  ), {
    get(target, key) {
      if (key in target) return Reflect.get(target, key)
      return state(() => Reflect.get(val(target), key))
    },
    set: () => false,
  }) as UseProps<object>
  let props: UseProps<object> | undefined
  const layers: Map<string, Configuration>[] = []

  /** 每个 use 容器单独记录函数位置，数组展开顺序与插件声明顺序一致。 */
  return (layer: number, input: UseInput | undefined, reconnect: boolean) => {
    const previous = layers[layer]
    const configurations = new Map<string, Configuration>()
    const declarations: object[] = []
    /** 保留完整数组下标。前一项变成普通 Plugin 时，后一项仍拥有原作用域。 */
    function visit(item: UseInput, path: string): void {
      if (Array.isArray(item)) {
        item.forEach((child, index) => visit(child, path + '/' + index))
      } else if (isFunction(item)) {
        let current = previous?.get(path)
        if (!current || (!reconnect && current.factory !== item)) {
          current?.dispose()
          current = runWithOwner(owner, () => createRoot(dispose => ({
            factory: item, result: item(props ??= createProps()), dispose,
          })))
        } else if (reconnect) current.factory = item
        previous?.delete(path)
        configurations.set(path, current)
        visit(current.result, path + '()')
      } else declarations.push(readPlugin(item as PluginInput))
    }
    if (input !== undefined) visit(input, '')
    previous?.forEach(config => config.dispose())
    layers[layer] = configurations
    return declarations
  }
}

/** 普通插件无需创建代理。嵌套数组沿用 use 的递归展开。 */
export function collectPluginDeclarations(input: UseInput | undefined): object[] | undefined {
  if (input === undefined) return []
  if (Array.isArray(input)) {
    if (input.some(item => Array.isArray(item) || isFunction(item))) return undefined
    return input.map(readPlugin)
  }
  return isFunction(input) ? undefined : [readPlugin(input as PluginInput)]
}

/**
 * 与 use 展开共享声明位置，只把主动登记的成员交给宿主。
 * 同位置的配置保持不变时，其他位置的更新不能使它重新取得覆盖权。
 */
export function bindPluginMembers(
  layers: (() => object | undefined)[],
  register: (members: object) => () => void,
) {
  const active = new Map<number, { plugin: object; revoke: (() => void)[] }>()
  createRenderEffect(
    () => layers.map(read => read()),
    plugins => {
      plugins.forEach((plugin, index) => {
        const previous = active.get(index)
        if (previous?.plugin === plugin) return
        previous?.revoke.forEach(remove => remove())
        active.delete(index)
        const members = plugin && getHostMembers(plugin)
        if (members) active.set(index, { plugin, revoke: members.map(register) })
      })
    },
  )
}

/**
 * Plugin 的定义与实例创建。
 *
 * 以名称和业务 pluginCore 创建可配置工厂；每次配置调用只运行一次 pluginCore，收集声明并
 * 返回完整 Controller 与保存声明的 Plugin。
 *
 * 定义可以放模块顶层；配置调用会立即执行 pluginCore 并创建状态，因此必须在组件内完成，
 * 组件逻辑和插件内部使用 configPlugin，仅 JSX 的 use 属性可以直接调用插件。
 */
import {
  hasProperty,
  isObject,
  isString,
} from '@edsolater/fnkit'
import { getOwner } from '@/foundation'
import { createDomProxy, type DomProxy } from './domProxy'
import type { ShadowProps } from '../../Piv/plugin/mergePivProps'
import type { PivTag } from '../../Piv/domMap'
import type { PropsDeclarationInput } from '../../tools/propsDeclaration/shadowProps'

/** 识别 Plugin 声明，不参与节点状态存储。 */
export const pluginMarker = Symbol('nodePlugin')

/**
 * 提交一份补充声明。
 *
 * 声明在节点创建前参与结构字段（as、if）解析，在节点创建后进入字段合并与绑定；
 * 调用者直接提供的 Props 优先。children 仍由直接 Props 提供。
 * @param props - 要补充的节点属性
 */
export type PluginAddProps<Props extends object = ShadowProps<PivTag>> = (
  props: Partial<Props> & PropsDeclarationInput<Props>,
) => void

/** 带标识的补充声明；不接收元素，也不执行节点接入。 */
export type Plugin<Props extends object = object> = Partial<Props> &
  PropsDeclarationInput<Props> & {
    readonly [pluginMarker]: string
  }

/** 仅记录显式交付宿主的成员，Plugin 本身仍只携带节点声明。 */
const hostMembers = new WeakMap<object, object[]>()

/** 接入 use 时按登记顺序读取本次配置对宿主的贡献。 */
export function getHostMembers(plugin: object) {
  return hostMembers.get(plugin)
}

/** pluginCore 在配置时使用的上下文。 */
export type PluginCoreContext<
  Options extends object,
  Props extends object = ShadowProps<PivTag>,
> = {
  /** 本次能力构建的配置；声明消费时保留其动态读取契约。 */
  pluginOptions: Options

  /** 收集统一 ShadowProps；包含 as、if、domRef 和 use。 */
  addProps: PluginAddProps<Props>

  /** 向接入此插件的组件登记控制成员，独立于配置者取得的返回值。 */
  addController(members: object): void

  /** 同步构建时读取以准备首次节点获取；重复读取返回同一代理。 */
  readonly domProxy: DomProxy<HTMLElement>

  /** 组合构建内部共享身份，不是公开配置。 */
  id?: object
}

/**
 * 配置时准备状态与完整 Controller，并提交声明。
 * @param context - 当前插件的配置和属性入口
 * @returns 公开给调用方的控制方法和状态
 */
export type PluginCore<
  Options extends object,
  Members extends object,
  Props extends object = ShadowProps<PivTag>,
> = (context: PluginCoreContext<Options, Props>) => Members

/** use 只关心 plugin；能力结果中的附加字段不参加节点属性合并。 */
export type PluginInput =
  | Plugin
  | {
      readonly plugin: Plugin
      [extra: string]: unknown
    }

/** 单元能力每次构建的完整结果。 */
export type PluginResult<
  Members extends object,
  Props extends object = object,
> = {
  readonly plugin: Plugin<Props>
  readonly controller: Members
}

/** 接收配置并创建 Plugin 与 Controller 的函数；每次调用构建一个独立实例。 */
export type InactivePlugin<
  Options extends object = object,
  Members extends object = object,
  Props extends object = object,
> = {} extends Options
  ? (pluginOptions?: Options) => PluginResult<Members, Props>
  : (pluginOptions: Options) => PluginResult<Members, Props>

/**
 * 根据既有 pluginMarker 识别 Plugin 对象。
 * @param input - 待识别的对象
 * @returns 是否带有有效的插件标记
 */
export function isPlugin(input: unknown): input is Plugin {
  return (
    isObject(input) &&
    hasProperty(input, pluginMarker, (marker): marker is string =>
      isString(marker),
    )
  )
}

/**
 * 从 Plugin 或携带有效 plugin 的对象取出 Plugin；普通回调和无效对象被拒绝。
 * @param input - 插件本身或含插件的构建结果
 * @returns 可安装的插件，输入无效时抛 TypeError
 */
export function readPlugin(input: PluginInput): Plugin {
  if (isPlugin(input)) return input
  if (hasProperty(input, 'plugin') && isPlugin(input.plugin))
    return input.plugin
  throw new TypeError('需要 Plugin，或包含有效 plugin 的对象')
}

/**
 * 用稳定名称和业务 pluginCore 定义能力。
 * 定义阶段不运行 pluginCore；每次配置调用运行一次 pluginCore，返回 Plugin 与完整 Controller。
 * 配置调用在组件作用域内完成，节点挂载不会再次运行 pluginCore。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const highlight = createInactivePlugin({
 *   name: 'highlight',
 *   pluginCore({ pluginOptions, addProps }: PluginCoreContext<{ color: string }>) {
 *     addProps({ style: { color: pluginOptions.color } })
 *     return {}
 *   },
 * })
 * // 在组件内配置并取得插件。
 * const { plugin: highlight_ } = configPlugin(highlight, { color: 'red' })
 * const view = <Card use={highlight_}>高亮信息</Card>
 * @param buildTimeDefinitions - 能力名称和安装逻辑
 * @returns 用配置构建插件和控制器的函数
 */
export function createInactivePlugin<
  Options extends object,
  Members extends object,
  Props extends object = ShadowProps<PivTag>,
>(buildTimeDefinitions: {
  /** 直接用作 data-plugin 中的一个完整名称，不做拼接和转换。 */
  name: string
  pluginCore: PluginCore<Options, Members, Props>
}): InactivePlugin<Options, Members, Props> {
  const { name, pluginCore } = buildTimeDefinitions
  // 身份跟随能力，宿主名称与交互状态不参与命名。由 use 声明合并，卸载时一并撤回。
  // 同一能力可能既被其他插件组合，也由宿主直接使用。只合并名称，不合并实例。
  const htmlProps = {
    'data-plugin': (previous?: string) => {
      if (!previous) return name
      return previous.split(' ').includes(name) ? previous : `${previous} ${name}`
    },
  }
  return ((pluginOptions: Options = {} as Options) => {
    const shadowProps: object[] = []
    const addProps: PluginAddProps<Props> = props => shadowProps.push(props)
    const owner = getOwner()
    let cachedDomProxy: DomProxy<HTMLElement> | undefined
    let members: object[] | undefined
    const controller = pluginCore({
      addController: entry => { (members ??= []).push(entry) },
      pluginOptions,
      addProps,
      /**
       * 首次访问时创建节点代理。
       * @returns 当前实例共用的 DOM 代理
       */
      get domProxy() {
        if (!cachedDomProxy) {
          const first = Promise.withResolvers<HTMLElement>()
          // 固定首次 DOM；if 显隐复用该元素，不追踪宿主替换。
          shadowProps.push({ domRef: (el: HTMLElement) => first.resolve(el) })
          cachedDomProxy = createDomProxy(first.promise, owner)
        }
        return cachedDomProxy
      },
    })

    const plugin_ = { [pluginMarker]: name, shadowProps } as Plugin<Props>
    if (members) hostMembers.set(plugin_, members)
    Object.assign(plugin_, { htmlProps })
    return { plugin: plugin_, controller }
  }) as InactivePlugin<Options, Members, Props>
}

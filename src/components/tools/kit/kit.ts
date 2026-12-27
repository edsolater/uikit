/**
 * kit 是组件的统一创建入口。
 *
 * 根据定义接入身份标记、根样式、结构查看及可选的输入控制与实例集合。
 *
 * 共同接线由通用层承担，让组件函数集中表达自身业务。
 */
import { isFunction } from '@edsolater/fnkit'
import {
  createComponent,
  getOwner,
  isState,
  val,
  mergeProps,
  omitProps,
  useContext,
  createRenderEffect,
  onCleanup,
  runWithOwner,
  untrack,
  type JSX,
  type Source,
} from '@/foundation'
import type { RefReceiver } from '@/capabilities/createRef'
import { provideKitInstanceContext } from './kitContext'
import type { JSXable } from '../toJSX'
import type { PivProps } from '../../Piv/Piv'
import type { PivTag } from '../../Piv/domMap'
import type { VariantPropsGroup } from '../../kits/utils/parseVariantProps'
import { bindStyleConfig } from '../styleConfig'
import type { StyleConfigDefinition } from '../styleConfigShortcuts'
import { ElementDeclarationsContext } from '../../Piv/elementDeclarations'
import {
  ComponentIdentityMarker,
  type ComponentIdentityMarkerDisplayProps,
} from './ComponentIdentityMarker/ComponentIdentityMarker'
import type { ControllerProps } from '../createPropsController'
import { createControllerRegistry } from './controllerRegistry'
import type { PropsDeclarationInput } from '../propsDeclaration/shadowProps'
import { bindControllerMembers } from './controllerMembers'
import { createKitProps } from './createKitProps'

// =============================================================================
// 公共输入
// =============================================================================

/** 由上游接收当前实例的 Controller；ref 本身不属于可干预的输入。 */
export interface KitControllerProps<Controller> {
  /** 初始接入有效 ref 时登记实例。换接收器仍交付同一个 Controller。 */
  ref?: Source<RefReceiver<Controller> | undefined>
}

/** 样式快捷字段和配置对象共用同一份字段声明。 */
type StyleFields<Config> = { [Key in keyof Config]?: Source<Config[Key] | undefined> }

export type KitStyleConfigProps<Config> = StyleFields<Config> & {
  /** 省略的字段沿用组件默认样式；原生 CSS 输入仍由 Piv.style 承担。 */
  $styleConfig?: Source<(keyof Config extends never ? object : StyleFields<Config>) | undefined>
}

/** 公共输入的角色选择；所有字段可省略，不从组件实现反推。 */
export interface KitPropsConfig {
  /** 业务字段写完成值，必填性描述消费时的要求。 */
  props?: object
  /** 普通内容需要限定值域时在这里声明，保留必填或可选修饰。 */
  children?: unknown
  $styleConfig?: object
  controller?: { props: object }
  domTag?: PivTag
}

/** 可选配置保留已声明的值域，省略或只声明 undefined 时采用默认值。 */
type KitRole<Config, Key extends PropertyKey, Default> = Key extends keyof Config
  ? NonNullable<Config[Key]> extends never ? Default : NonNullable<Config[Key]>
  : Default

/**
 * 只包装顶层字段。Required 提供必有的键，值仍从原定义取得，保留选填的 undefined。
 * 收集各分支的键，排除当前分支没有的字段，避免 Source 包装后混用互斥模式。
 */
type KitSources<Fields, Keys extends PropertyKey = Fields extends unknown ? keyof Fields : never> =
  Fields extends unknown
    ? { [Key in keyof Required<Fields>]: Source<Fields[Key]> } &
      { [Key in Exclude<Keys, keyof Fields>]?: never }
    : never

/** 普通内容可以通过 Controller 函数提供。业务工厂直接声明在 props.children。 */
type KitChildren<Content, Controller> = {
  [Key in keyof Required<Content> as Key extends 'children' ? Key : never]:
    Source<Content[Key]> | ((controller: Controller) => Source<Content[Key]>)
}

/** 业务字段与公共字段同名时，采用组件声明的值域和消费方式。 */
type KitCommonProps<Config extends KitPropsConfig, Controller = KitRole<Config, 'controller', { props: object }>> =
  Omit<PivProps<KitRole<Config, 'domTag', 'div'>>, 'children' | 'shadowProps' | 'use'> &
  ComponentIdentityMarkerDisplayProps &
  KitStyleConfigProps<KitRole<Config, '$styleConfig', {}>> &
  KitControllerProps<Controller> &
  { name?: Source<string | undefined> } &
  KitChildren<'children' extends keyof Config ? Config : { children?: JSXable }, Controller>

/** 延迟展开补充字段，让所有层级沿用同一份公开契约。 */
interface KitSupplementalProps<Config extends KitPropsConfig> {
  shadowProps?: PropsDeclarationInput<KitProps<Config>>['shadowProps']
  /** props 是本实例共享的 Promise 代理，可在属性解析完成前把字段交给插件。 */
  use?: PropsDeclarationInput<KitProps<Config>>['use']
}

/** 核心按业务定义消费输入，调用处可通过直接声明或补充声明提供。 */
export type KitProps<Config extends KitPropsConfig = {}> =
  Omit<KitCommonProps<Config>, keyof KitRole<Config, 'props', {}>> &
  KitSources<KitRole<Config, 'props', {}>> &
  KitSupplementalProps<Config>

// =============================================================================
// 实例控制与组件契约
// =============================================================================

/** 快捷字段在入口归入 $styleConfig，通用子内容在交付时已经绑定 Controller。 */
type InstanceProps<Props> = {
  [Key in keyof Props as Key extends `$${string}` ? Key extends '$styleConfig' ? Key : never : Key]:
    Key extends 'children' ? Exclude<Props[Key], (controller: KitRefController<Props>) => unknown> : Props[Key]
}

/** 业务接口继承 KitController 并直接声明额外能力。 */
export interface KitController<Config extends { props: object }> {
  /** 插件和外部回调可以在运行时增加成员，已声明的字段仍保留自身类型。 */
  [member: string]: any
  props: ControllerProps<InstanceProps<Config['props']>>
}

/** 批量路径和组件作者的必填成员只依据静态声明，动态方法留给单个实例。 */
export type DeclaredMembers<T> = {
  [K in keyof T as string extends K ? never : number extends K ? never : K]: T[K]
}

/** 核心渲染期间取得的实例上下文；ControllerMembers 只包含已声明的业务能力。 */
export interface KitComponentContext<
  ControllerMembers extends object = object,
> {
  /** 与 ComponentIdentityMarker 共用的组件身份，核心可用它声明根元素的 class。 */
  name: string
  /**
   * 将清理动作绑定到当前实例，卸载时执行。
   * 可解构后在事件中调用，资源仍归创建该上下文的实例所有。
   * @param cleanup - 实例卸载时执行的动作
   */
  onCleanup: (cleanup: () => void) => void
  /**
   * 在核心读取 children 前，分次将自有业务成员加入当前实例的 Controller。
   * 组件没有自有业务成员时，可直接使用 Kit 提供的 Controller。
   * @param members - 要公开给调用方的成员
   */
  addController(members: Partial<ControllerMembers>): void
}

export type KitRefController<Props> = Props extends KitControllerProps<infer Controller>
  ? Controller
  : never

// =============================================================================
// 组件定义与创建
// =============================================================================

/** ref 由 Kit 交付，补充容器由声明层合并。核心消费合并后的各个字段。 */
type KitRenderProps<Props> = Omit<InstanceProps<Props>, 'ref' | 'shadowProps' | 'use'>

/** 定义输入读取与根样式解释。 */
export type KitOptions<Props extends object> = {
  /** 默认由 Kit 传入 Controller。业务内容工厂自行调用时显式关闭。 */
  controllerChildren?: true
  /** 所有实例共用的组件身份，同时交给 Marker 与核心上下文。 */
  name: string
  /** 应用根开启独立的祖先查询范围。 */
  contextRoot?: true
  /** 当前定义使用嵌套层级时的上限。 */
  maxNestingLevel?: number
  /**
   * Component 本身使用的职责说明 componentDescription，属于 KitOptions；具体实例的 label 属于 PivProps。
   * 交给 ComponentIdentityMarker 呈现，与实例名称独立，不参与原生无障碍命名。
   */
  componentDescription?: string
  /** 互斥分组和候选字段，供未声明的分组取得默认来源。 */
  variantGroups?: readonly Pick<
    VariantPropsGroup<
      Extract<keyof Props, string>,
      Extract<keyof Props, string>
    >,
    'groupName' | 'candidates'
  >[]
  /** 根节点绑定的样式解释表。字段值域由样式文件中的 StyleConfig 校验。 */
  $styleConfig?: StyleConfigDefinition
}

/**
 * 渲染组件核心内容。
 * @param props - 本次实例的输入属性
 * @param context - 当前实例的控制器和渲染工具
 * @returns 组件内容
 */
type KitRenderer<Props, Controller> = (
  props: Props,
  context: KitComponentContext<Omit<DeclaredMembers<Controller>, 'props'>>,
) => JSX.Element

/**
 * 将组件定义和核心渲染函数组合为组件入口，并提供已登记的实例集合。
 *
 * 普通定义从 ref 取得实例类型。泛型定义在 render 上直接声明业务关联。
 * options 固定身份与样式解释；render 创建实例内容，并在返回前交付已声明的业务能力。
 * 引用交付由 Kit 负责，核心不消费 ref。
 *
 * 每个实例都有 Controller。创建时提供 ref 或通用函数式 children 的实例可从 getControllers 查询。
 * 函数式 children 在子内容消费处取得当前 Controller，与 ref 和 useController 共用同一实例。
 * 请直接传入回调，例如 JSX 中的箭头函数或回调变量。普通 JSX 保持惰性，Loop 等
 * 在构造时指定 controllerChildren: false 的组件沿用自己的函数参数。
 * 组件若有专有 Controller 能力，需在读取 children 前调用 addController。
 * 之后替换 ref 会取得同一个 Controller，卸载时退出实例集合。
 * render 在实例创建时执行一次，动态输入由实际消费点读取，不通过重跑 render 更新。
 * 样式配置作为根声明交给内部真实元素；实例名称由 Piv 负责节点语义，kit 与 Marker 不增加容器 DOM。
 * @param options - 组件身份和样式配置
 * @param render - 创建实例内容的函数
 * @returns 可渲染并查询实例的组件
 *
 * @example
 * type FlexProps = KitProps<{ $styleConfig: FlexStyleConfig; controller: FlexController }>
 * interface FlexController extends KitController<{ props: FlexProps }> {}
 * const Flex = kit<FlexProps>(
 *   { name: 'Flex', $styleConfig: flexStyleConfig },
 *   (props, { name }) => <Piv shadowProps={props} class={name}>{props.children}</Piv>,
 * )
 *
 * @example
 * <Button appearance="filled">
 *   {({ loading }) => (
 *     <Show when={loading} fallback="提交">提交中</Show>
 *   )}
 * </Button>
 */
export function kit<
  Props extends ComponentIdentityMarkerDisplayProps & Pick<PivProps, 'label'>,
>(
  options: KitOptions<Omit<Props, 'ref'>>,
  render: KitRenderer<KitRenderProps<Props>, KitRefController<Props>>,
): (props: Partial<Props>) => JSX.Element
/** 业务泛型从 render 传播至调用，只有明确关闭 Controller 时才交给业务工厂。 */
export function kit<Props extends object>(
  options: Omit<KitOptions<Record<string, unknown>>, 'controllerChildren'> & {
    controllerChildren?: boolean
  },
  render: (
    props: Props,
    context: KitComponentContext<Omit<DeclaredMembers<KitRefController<Props>>, 'props'>>,
  ) => JSX.Element,
): (props: Partial<Props>) => JSX.Element
// 定义组件，为每个实例接入控制器、上下文和根节点声明
export function kit<
  Props extends ComponentIdentityMarkerDisplayProps & Pick<PivProps, 'label'>,
  Controller extends { props: object },
>(
  options: Omit<KitOptions<Omit<Props, 'ref'>>, 'controllerChildren'> & {
    controllerChildren?: boolean
  },
  render: KitRenderer<Props, Controller>,
) {
  const { controllerChildren = true } = options

  /**
   * 接收上游输入，创建带身份说明与根声明的实例内容。
   * Controller 与组件实例同寿命，字段控制从具体字段入口取得。
   * @param sourceInput - 上游传入的组件属性
   * @returns 当前实例的渲染结果
   * @example
   * Component(sourceInput) // 为本次渲染建立实例
   */
  const Component = (sourceInput: object) => {
    /**
     * 字段查询在当前实例上下文内准备，所有交付入口共用下面的 Controller。
     * @param key - 要读取的属性名
     * @returns 跟踪该属性的 State
     */
    let getPropState: (key: keyof Props) => unknown
    const controller = { props: (key: keyof Props) => getPropState(key) } as Controller
    return provideKitInstanceContext(Component, controller, renderInstance, options, sourceInput)

    /**
     * 准备实例输入，再依次建立组件标记、根声明并渲染核心内容。
     * @returns 含组件身份和根声明的内容
     * @example
     * renderInstance() // 把本实例声明接到根节点
     */
    function renderInstance() {
      // 入口接受公共补充声明；归一后以定义处的 Props 契约进入核心。
      const rawProps = sourceInput as Props & KitControllerProps<Controller>
      // JSX 子树通常由 getter 创建。只检查直接提供的函数，避免提前创建普通子内容。
      const directChildValue = !controllerChildren
        ? undefined
        : Object.getOwnPropertyDescriptor(rawProps, 'children')?.value
      /** Kit 通用回调取得 Controller，业务内容工厂由组件自行调用。 */
      const renderControllerChildren = !isState(directChildValue) && isFunction(directChildValue) ? directChildValue : undefined
      /** 登记只依赖创建时的交付入口，与字段是否被读取无关。 */
      const includeInRegistry = Boolean(renderControllerChildren || untrack(() => val(rawProps.ref)))
      /**
       * 为通用函数式子内容提供当前 Controller，等实际渲染子内容才调用回调。
       * @param renderChild - 接收本实例控制器的渲染函数
       * @returns 读取 children 时才调用渲染函数的属性对象
       */
      function bindControllerToChildren(renderChild: (controller: Controller) => unknown) {
        return mergeProps(omitProps(rawProps, 'children' as keyof typeof rawProps), {
          get children() { return renderChild(controller) },
        }) as typeof rawProps
      }
      const {
        props: renderProps,
        pluginLayers,
        getPropState: lookup,
        markerProps,
      } = createKitProps<Props>(
        renderControllerChildren ? bindControllerToChildren(renderControllerChildren) : rawProps,
        options,
      )
      // ref 接收 Kit 交付的实例，换接收器由上游负责。
      function rejectRefWrite(): never {
        throw new TypeError('字段 ref 只允许通过 Props 提供，无法由 Controller 写入')
      }
      getPropState = key => {
        const field = lookup(key)
        if (key === 'ref') field.set = rejectRefWrite
        return field
      }
      const { addController, receiveElement } = bindControllerMembers(
        controller, rawProps, key => val(lookup(key as keyof Props)), pluginLayers,
      )
      // 准备同根组合与本实例能力，资源仍绑定当前组件作用域。
      const inheritedDeclarations = useContext(ElementDeclarationsContext)
      const owner = getOwner()
      const renderContext: KitComponentContext<Omit<DeclaredMembers<Controller>, 'props'>> = {
        name: options.name,
        // 在创建实例的作用域里登记清理动作
        onCleanup: cleanup => runWithOwner(owner, () => onCleanup(cleanup)),
        // 把新成员加到已公开的控制器上，保留原有引用
        addController,
      }
      // Marker 只建立组件身份和说明边界；children 延迟创建，使核心处于此身份的作用域内。
      return createComponent(ComponentIdentityMarker, {
        componentName: options.name,
        get label() {
          // Marker 只读标签，不替组件认领字段或提前合并来源。
          return markerProps.label
        },
        get descriptionDisplay() {
          return markerProps.descriptionDisplay
        },
        componentDescription: options.componentDescription,
        get children() {
          return createComponent(renderWithRootDeclarations, {})
        },
      })

      /**
       * 在 Marker 作用域内组合本实例的根声明，再创建共享这些声明的核心内容。
       * 配置保持惰性，由真实根元素消费；声明在根元素处终止向子内容传递。
       * @returns 共享当前根声明的组件内容
       * @example
       * renderWithRootDeclarations() // 根元素接收样式声明，不再往子内容传递
       */
      function renderWithRootDeclarations() {
        const declarations = [...inheritedDeclarations]
        if (receiveElement) declarations.push({ receiveElement })
        if (options.$styleConfig) {
          // 样式配置由本层解释并显式交给根声明，不再自动交给下层 Kit 重复解释。
          declarations.push(
            bindStyleConfig(
              options.$styleConfig,
              renderProps as {
                $styleConfig?: Source<Record<string, unknown> | undefined>
              },
            ),
          )
        }
        return createComponent(ElementDeclarationsContext, {
          value: declarations,
          get children() {
            return createComponent(renderCore, {})
          },
        })
      }

      /**
       * 渲染组件核心。需要登记的实例在此接通 ref，卸载时退出集合。
       * ref 换接始终交付同一个 Controller。
       * @returns 组件核心渲染结果
       * @example
       * renderCore() // 取得当前实例的渲染结果
       */
      function renderCore() {
        const content = render(renderProps, renderContext)
        if (includeInRegistry) {
          onCleanup(register(controller))
          // 只跟踪接收器的替换，不重跑核心或重建 Controller。
          createRenderEffect(
            () => val(rawProps.ref),
            receive => receive?.(controller),
          )
        }
        return content
      }
    }
  }

  const register = createControllerRegistry<Controller>(Component)
  return Component
}

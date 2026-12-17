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
  mergeProps,
  omitProps,
  useContext,
  createRenderEffect,
  onCleanup,
  runWithOwner,
  untrack,
  type JSX,
  type Source,
  type Val,
} from '@/foundation'
import type { RefReceiver } from '@/capabilities/createRef'
import { provideKitInstanceContext } from './kitContext'
import type { PivProps } from '../../Piv/Piv'
import type { PivTag } from '../../Piv/domMap'
import type { Token } from '@/style-system'
import type { VariantPropsGroup } from '../../kits/utils/parseVariantProps'
import { bindStyleConfig, type StyleConfig } from '../styleConfig'
import type { StyleConfigInputProps } from '../parseStyleConfigProps'
import type { commonFields } from './commonFields'
import { ElementDeclarationsContext } from '../../Piv/elementDeclarations'
import {
  ComponentIdentityMarker,
  type ComponentIdentityMarkerDisplayProps,
} from './ComponentIdentityMarker/ComponentIdentityMarker'
import type { ControlledProps, ControllerProps } from '../propDefinition'
import {
  createControllerRegistry,
  type ControllerRegistry,
  type KitRegistryBinding,
} from './controllerRegistry'
import type { PropsDeclarationInput } from '../propsDeclaration/shadowProps'
import { createKitProps } from './createKitProps'

// =============================================================================
// 公共输入与字段协议
// =============================================================================

/** 由上游接收当前实例的 Controller；ref 本身不属于可干预的输入。 */
export interface KitControllerProps<Controller> {
  /** 初始接入有效 ref 时登记实例。换接收器仍交付同一个 Controller。 */
  ref?: RefReceiver<Controller>
}

/** 将组件独立声明的样式配置包装为输入；整个配置与各字段均可使用 Source。 */
export type KitStyleConfigProps<Config> = {
  /** 省略的字段沿用组件默认样式；底层 CSS 输入仍由 Piv.style 承担。 */
  $styleConfig?: keyof Config extends never
    ? Source<object | undefined>
    : Source<
        { [Key in keyof Config]?: Source<Config[Key] | undefined> } | undefined
      >
}

/** 公共输入的角色选择；所有字段可省略，不从组件实现反推。 */
export interface KitPropsConfig {
  $styleConfig?: object
  controller?: { props: object }
  domTag?: PivTag
}

/** 可选配置保留已声明的值域，省略或只声明 undefined 时采用默认值。 */
type KitRole<Config, Key extends PropertyKey, Default> = Key extends keyof Config
  ? NonNullable<Config[Key]> extends never ? Default : NonNullable<Config[Key]>
  : Default

/** 组件公共输入；通用子内容沿用 Piv 的渲染契约，可独立选择样式、控制器和原生标签。 */
export type KitProps<Config extends KitPropsConfig = {}> =
  PivProps<KitRole<Config, 'domTag', 'div'>> &
  ComponentIdentityMarkerDisplayProps &
  KitStyleConfigProps<KitRole<Config, '$styleConfig', {}>> &
  KitControllerProps<KitRole<Config, 'controller', { props: object }>>

// =============================================================================
// 实例控制与组件契约
// =============================================================================

/** 业务接口继承 KitController 并直接声明额外能力，组件定义决定字段写权限。 */
export interface KitController<Config extends { props: object }> {
  props: ControllerProps<Config['props']>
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
   */
  onCleanup: (cleanup: () => void) => void
  /**
   * 在核心读取 children 前，将自有业务成员加入当前实例的 Controller。
   * 组件没有自有业务成员时，可直接使用 Kit 提供的 Controller。
   */
  exposeController(members: ControllerMembers & object): void
}

/** 组件的调用输入、实例控制器与可选样式 Token 集合。 */
export interface KitComponentConfig {
  props: unknown
  controller: unknown
  $styleTokens?: unknown
}

/** 已归入当前组件字段的直接调用输入，公共容器由调用入口另行提供。 */
type KitDirectInput<Props extends object> = Omit<
  StyleConfigInputProps<Props>,
  'shadowProps' | 'use'
>

/** 调用方明确提供补充来源时，业务字段可由来源提供；children/ref仍沿直接输入契约。 */
type KitProvidedInput<Props extends object> = Partial<
  Omit<KitDirectInput<Props>, 'children' | 'ref'>
> &
  Pick<
    KitDirectInput<Props>,
    Extract<keyof KitDirectInput<Props>, 'children' | 'ref'>
  > &
  (
    | {
        shadowProps: NonNullable<
          PropsDeclarationInput<
            StyleConfigInputProps<Props> & object
          >['shadowProps']
        >
      }
    | {
        use: NonNullable<
          PropsDeclarationInput<StyleConfigInputProps<Props> & object>['use']
        >
      }
  )

/** 普通子内容可以由 Controller 生成；组件已有的函数输入协议保持原样。 */
type KitChildrenInput<Children, Controller> = [Controller] extends [never] ? Children :
  [Extract<Children, (...args: never[]) => unknown>] extends [never]
    ? Children | ((controller: Controller) => Children)
    : Children

type KitRefController<Props> = Props extends { ref?: RefReceiver<infer Controller> }
  ? Controller
  : never

/** 接管子内容的组件允许传入工厂来源，其他回调沿用组件自己的声明。 */
type FactoryInput<Props> = {
  [Key in keyof Props]: Key extends 'children'
    ? Props[Key] extends (...args: never[]) => unknown ? Source<Props[Key]> : Props[Key]
    : Props[Key]
}

type WithKitChildren<Input, Controller> = {
  [Key in keyof Input]: Key extends 'children'
    ? KitChildrenInput<Input[Key], Controller>
    : Input[Key]
}

/** 逐分支保留业务字段关联与必填约束；函数式子内容取得当前实例的 Controller。 */
export type KitInputProps<Props extends object, Controller = KitRefController<Props>> =
  Props extends unknown
    ? WithKitChildren<KitDirectInput<Props> | KitProvidedInput<Props>, Controller> &
      PropsDeclarationInput<StyleConfigInputProps<Props> & object>
    : never

/** 组件预先声明的调用与控制契约；kit 据此为 render 提供上下文并校验实现。 */
export type KitComponent<Config extends KitComponentConfig> = {
  (
    props: Config['props'] extends object
      ? KitInputProps<Config['props'], Config['controller']>
      : StyleConfigInputProps<Config['props']>,
  ): JSX.Element
} & KitRegistryBinding<ControllerRegistry<Config>>

// =============================================================================
// 组件定义与创建
// =============================================================================

/** 公共输入按所属层的规则交付，业务字段与子内容统一取得 State。 */
type KitRenderProps<Props> = Omit<ControlledProps<Props, typeof commonFields>, 'ref'>

/** 组件创建时固定的定义事实，与每个实例传入的 Props 分开。 */
export interface KitOptionsConfig<Props extends object = object> {
  props: Props
  $styleTokens?: unknown
}

/** 定义输入读取与根样式解释，样式 Token 集合缺省为 undefined。 */
export type KitOptions<Config extends KitOptionsConfig> = {
  /** 限制 Controller 写入的业务字段，读取方式不受影响。 */
  readonlyProps?: readonly (keyof Config['props'])[]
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
      Extract<keyof Config['props'], string>,
      Extract<keyof Config['props'], string>
    >,
    'groupName' | 'candidates'
  >[]
  /** 原样登记到 getControllers(Component).style 的定义级 Token 集合。 */
  $styleTokens?: '$styleTokens' extends keyof Config
    ? Config['$styleTokens']
    : undefined
} & StyleRequirement<Config['props']>

/** ref 必须能接收框架实际提供的字段访问器与组件交付的业务成员。 */
type RefRequirement<Props, Accessor = ControllerProps<Props>> = KitControllerProps<
  { props: Accessor } & Omit<KitRefController<Props>, 'props'>
>

type KitDefinitionOptions<Props extends object, StyleTokens> = KitOptions<{
  props: Omit<Props, 'ref'>
  $styleTokens: StyleTokens
}>

type KitRenderer<Props, Controller> = (
  props: KitRenderProps<Props>,
  context: KitComponentContext<Omit<Controller, 'props'>>,
) => JSX.Element

/**
 * 将组件定义和核心渲染函数组合为组件入口，并提供已登记的实例集合。
 *
 * 普通定义从 ref 取得实例类型。泛型定义在 render 上直接声明业务关联。
 * options 固定身份、禁写字段与样式解释；render 创建实例内容，并在返回前交付已声明的业务能力。
 * 引用交付由 Kit 负责，核心不消费 ref。
 *
 * 每个实例都有 Controller。创建时提供 ref 或通用函数式 children 的实例可从 getControllers 查询。
 * 函数式 children 在子内容消费处取得当前 Controller，与 ref 和 useController 共用同一实例。
 * 请直接传入回调，例如 JSX 中的箭头函数或回调变量。普通 JSX 保持惰性，Loop 等
 * 在构造时指定 controllerChildren: false 的组件沿用自己的函数参数。
 * 组件若有专有 Controller 能力，需在读取 children 前调用 exposeController。
 * 之后替换 ref 会取得同一个 Controller，卸载时退出实例集合。
 * render 在实例创建时执行一次，动态输入由实际消费点读取，不通过重跑 render 更新。
 * 样式配置作为根声明交给内部真实元素；实例名称由 Piv 负责节点语义，kit 与 Marker 不增加容器 DOM。
 *
 * @example
 * type FlexProps = KitProps<{ $styleConfig: FlexStyleConfig; controller: FlexController }> & {
 *   // 自有输入
 * }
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
  StyleTokens extends Record<string, Token> | undefined = undefined,
>(
  options: KitDefinitionOptions<Props, StyleTokens> & NoInfer<Props extends RefRequirement<Props> ? unknown : never>,
  render: KitRenderer<Props, KitRefController<Props>>,
): KitComponent<{
  props: NoInfer<Props>
  controller: KitRefController<NoInfer<Props>>
  $styleTokens: StyleTokens
}>
/** 业务泛型从 render 传播至调用，只有明确关闭 Controller 时才交给业务工厂。 */
export function kit<
  // 这里只核对字段名，返回值随每次业务调用变化，避免提前固定泛型。
  Props extends { $styleConfig?: unknown } & RefRequirement<Props, (key: keyof Props) => never>,
  ControllerChildren extends boolean,
>(
  options: Omit<KitDefinitionOptions<Record<string, unknown>, undefined>,
    'controllerChildren' | '$styleConfig'> & NoInfer<StyleRequirement<Props>> & {
    controllerChildren?: ControllerChildren
  },
  render: (
    props: Props,
    context: KitComponentContext<Omit<KitRefController<Props>, 'props'>>,
  ) => JSX.Element,
): (props: KitInputProps<
  [ControllerChildren] extends [false] ? FactoryInput<Props> : Props,
  [ControllerChildren] extends [false] ? never : KitRefController<Props>
>) => JSX.Element
export function kit<
  Props extends ComponentIdentityMarkerDisplayProps & Pick<PivProps, 'label'>,
  Controller extends { props: object },
  StyleTokens extends Record<string, Token> | undefined = undefined,
>(
  options: Omit<KitDefinitionOptions<Props, StyleTokens>, 'controllerChildren'> & {
    controllerChildren?: boolean
  },
  render: KitRenderer<Props, Controller>,
) {
  const { controllerChildren = true } = options

  // 同一定义的实例共用注册入口；输入状态由实例各自持有。
  const registry = createControllerRegistry<
    Controller,
    StyleTokens
  >()
  if (options.$styleTokens) registry.addStyleTokens(options.$styleTokens)

  /**
   * 接收上游输入，创建带身份说明与根声明的实例内容。
   * Controller 与组件实例同寿命，字段控制从具体字段入口取得。
   */
  const Component = (sourceInput: object) => {
    /** 字段查询在当前实例上下文内准备，所有交付入口共用下面的 Controller。 */
    let getPropStateProxy: (key: keyof Props) => unknown
    const controller = { props: (key: keyof Props) => getPropStateProxy(key) } as Controller
    return provideKitInstanceContext(Component, controller, renderInstance, options)

    /**
     * 准备实例输入，再依次建立组件标记、根声明并渲染核心内容。
     */
    function renderInstance() {
      // 入口接受公共补充声明；归一后以定义处的 Props 契约进入核心。
      const rawProps = sourceInput as Props & KitControllerProps<Controller>
      // JSX 子树通常由 getter 创建。只检查直接提供的函数，避免提前创建普通子内容。
      const directChildValue = !controllerChildren
        ? undefined
        : Object.getOwnPropertyDescriptor(rawProps, 'children')?.value
      /** Kit 通用回调取得 Controller，业务自有的内容工厂沿用其字段协议。 */
      const renderControllerChildren = !isState(directChildValue) && isFunction(directChildValue) ? directChildValue : undefined
      /** 登记只依赖创建时的交付入口，与字段是否被读取无关。 */
      const includeInRegistry = Boolean(renderControllerChildren || untrack(() => rawProps.ref))
      /**
       * 为通用函数式子内容提供当前 Controller，等实际渲染子内容才调用回调。
       */
      function bindControllerToChildren(renderChild: (controller: Controller) => unknown) {
        return mergeProps(omitProps(rawProps, 'children' as keyof typeof rawProps), {
          get children() { return renderChild(controller) },
        }) as typeof rawProps
      }
      const {
        props: renderProps,
        getPropStateProxy: lookup,
        markerProps,
      } = createKitProps<Props>(
        renderControllerChildren ? bindControllerToChildren(renderControllerChildren) : rawProps,
        options,
      )
      getPropStateProxy = lookup
      // 准备同根组合与本实例能力，资源仍绑定当前组件作用域。
      const inheritedDeclarations = useContext(ElementDeclarationsContext)
      const owner = getOwner()
      const renderContext: KitComponentContext<Omit<Controller, 'props'>> = {
        name: options.name,
        /**
         * 将清理动作登记到本实例的创建作用域。
         */
        onCleanup: cleanup => runWithOwner(owner, () => onCleanup(cleanup)),
        /** 将核心业务能力合入已提供给实例作用域的同一个对象。 */
        exposeController: members => {
          Object.defineProperties(controller, Object.getOwnPropertyDescriptors(members))
        },
      }
      // Marker 只建立组件身份和说明边界；children 延迟创建，使核心处于此身份的作用域内。
      return createComponent(ComponentIdentityMarker, {
        componentName: options.name,
        get label() {
          // Marker只借读最终值，不预热核心的惰性合并Source或改变其认领时序。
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
       */
      function renderWithRootDeclarations() {
        const declarations = [...inheritedDeclarations]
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
       */
      function renderCore() {
        const content = render(renderProps, renderContext)
        if (includeInRegistry) {
          onCleanup(registry.register(controller))
          // 只跟踪接收器的替换，不重跑核心或重建 Controller。
          createRenderEffect(
            () => rawProps.ref,
            receive => receive?.(controller),
          )
        }
        return content
      }
    }
  }
  return registry.bindTo(Component)
}

// =============================================================================
// 定义的静态校验细节
// =============================================================================

/** 从已声明的样式配置输入还原值域，解开整体及字段 Source，不从处理函数反推。 */
type StyleContract<Config> = [NonNullable<Val<Config>>] extends [never]
  ? {}
  : {
      [Key in keyof NonNullable<Val<Config>>]: Val<
        NonNullable<Val<Config>>[Key]
      >
    }

/** 根元素只解释本作用域使用的配置子集；配置形状仍来自公开输入，处理函数不反向定义它。 */
type StyleRequirement<Props> = '$styleConfig' extends keyof Props
  ? {
      $styleConfig?: NoInfer<
        Partial<StyleConfig<StyleContract<Props['$styleConfig']>>> & object
      >
    }
  : { $styleConfig?: never }

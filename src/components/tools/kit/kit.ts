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
  mergeProps,
  omitProps,
  useContext,
  createRenderEffect,
  onCleanup,
  type JSX,
  type Source,
  type Val,
  type State,
} from '@/foundation'
import { getOwner, runWithOwner, untrack } from '@/foundation'
import type { RefReceiver } from '@/capabilities/createRef'
import { provideKitInstanceContext } from './kitContext'
import type { UnspecifiedKitController } from './controller'
import type { PivProps } from '../../Piv/Piv'
import type { PivTag } from '../../Piv/domMap'
import type { Token } from '@/style-system'
import type { VariantPropsGroup } from '../../kits/utils/parseVariantProps'
import { bindStyleConfig, type StyleConfig } from '../styleConfig'
import type { StyleConfigInputProps } from '../parseStyleConfigProps'
import {
  componentIdentityMarkerDisplayPropsDefinition,
  type ComponentIdentityMarkerDisplayPropDefinition,
} from './ComponentIdentityMarker/ComponentIdentityMarker.prop'
import { ElementDeclarationsContext } from '../../Piv/elementDeclarations'
import { ComponentIdentityMarker } from './ComponentIdentityMarker/ComponentIdentityMarker'
import type { ComponentIdentityMarkerDisplayProps } from './ComponentIdentityMarker/ComponentIdentityMarker'
import {
  type ControlledProps,
  type ControllerProps,
  type PropsDefinition,
  type PropDefinition,
} from '../propDefinition'
import {
  createControllerRegistry,
  type ControllerRegistry,
  type KitRegistryBinding,
} from './controllerRegistry'
import { pivPropsDefinition, type PivPropDefinition } from '../../Piv/Piv.prop'
import type { PropsDeclarationInput } from '../propsDeclaration/shadowProps'
import { createKitProps } from './prepareComponentProps'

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

/** 公共输入的集中默认值；未指定控制器时仅承诺通用输入协议。 */
type KitPropsDefaults = {
  $styleConfig: {}
  controller: { props: object }
  domTag: 'div'
}

/** 组件公共输入；通用子内容沿用 Piv 的渲染契约，可独立选择样式、控制器和原生标签。 */
export type KitProps<Config extends KitPropsConfig = {}> = PivProps<
  'domTag' extends keyof Config
    ? NonNullable<Config['domTag']> extends never
      ? KitPropsDefaults['domTag']
      : NonNullable<Config['domTag']>
    : KitPropsDefaults['domTag']
> &
  ComponentIdentityMarkerDisplayProps &
  KitStyleConfigProps<
    '$styleConfig' extends keyof Config
      ? NonNullable<Config['$styleConfig']> extends never
        ? KitPropsDefaults['$styleConfig']
        : NonNullable<Config['$styleConfig']>
      : KitPropsDefaults['$styleConfig']
  > &
  KitControllerProps<
    'controller' extends keyof Config
      ? NonNullable<Config['controller']> extends never
        ? KitPropsDefaults['controller']
        : NonNullable<Config['controller']>
      : KitPropsDefaults['controller']
  >

/** Kit 自己拥有的读取规则；不包含 Piv 或结构查看显示字段。 */
const kitCommonPropDefinition = {
  ref: 'only-through-prop',
  $styleConfig: 'source',
} as const

/** 公共字段协议的基础形状，与下方运行时公共定义对应。 */
type KitBasePropDefinition = PivPropDefinition &
  ComponentIdentityMarkerDisplayPropDefinition &
  typeof kitCommonPropDefinition

/**
 * 将组件自有的字段定义并入公共定义，同名字段以组件定义为准。
 * 泛型只接收组件自有定义，空对象表示没有自有字段。ref 始终只能由上游提供。
 */
export type KitPropDefinition<
  OwnDefinition extends Record<keyof OwnDefinition, PropDefinition> & {
    ref?: 'only-through-prop'
  },
> = Omit<KitBasePropDefinition, keyof OwnDefinition> & OwnDefinition

/** Kit 聚合契约的完整公共字段协议，各拥有者只声明自己的事实。 */
export const kitPropDefinition: KitPropDefinition<{}> = {
  ...pivPropsDefinition,
  ...componentIdentityMarkerDisplayPropsDefinition,
  ...kitCommonPropDefinition,
}

// =============================================================================
// 实例控制与组件契约
// =============================================================================

/**
 * 控制协议的具名输入：props 规定字段和值域。
 * controllerMembers 可补充业务能力，省略时不增加业务成员。
 */
export interface KitControllerConfig<Props extends object = object> {
  props: Props
  /** @deprecated 读取方式由构造选项提供，控制器只需要 Props。 */
  propDefinition?: PropsDefinition<Props>
  controllerMembers?: object
}

/** 业务能力与 props(key) 共用实例。组件定义决定已声明字段的写权限。 */
export type KitController<
  Config extends KitControllerConfig,
> = Omit<
  'controllerMembers' extends keyof Config
    ? NonNullable<Config['controllerMembers']> extends never
      ? object
      : NonNullable<Config['controllerMembers']>
    : object,
  'props'
> & {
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

type KitInputKey = string | number

/** 条目类型由每次调用提供。组件可以声明约束和默认条目类型。 */
/** @deprecated 在 render 上直接声明业务泛型。 */
export interface KitGenericProps {
  item: unknown
  props: { children?: unknown }
  defaultItem?: unknown
}

/** 输入也可随业务键变化。 */
/** @deprecated 在 render 上直接声明行与列键。 */
export interface KitKeyedProps extends KitGenericProps {
  key: KitInputKey
}

type KitGenericPropsAt<Family extends KitGenericProps, Item, Key extends KitInputKey = KitInputKey> =
  (Family & { item: Item; key: Key })['props']

type KitGenericBaseProps<Family extends KitGenericProps> = KitGenericPropsAt<
  Family,
  Family extends KitKeyedProps ? Record<KitInputKey, unknown> : Family['item']
>

type KitDefaultItem<Family extends KitGenericProps> =
  Family extends { defaultItem: Family['item'] } ? Family['defaultItem'] : Family['item']

/** 宿主和条目使用同一值域时，让显式 as 参与条目推导。 */
type KitGenericHostInput<Family extends KitGenericProps, Item> =
  KitGenericBaseProps<Family> extends { as?: infer Tag extends PivTag }
    ? [Family['item'], Tag] extends [Tag, Family['item']] ? { as?: Item } : {}
    : {}

type KitFunctionChildrenInput<Props extends { children?: unknown }, Input = KitInputProps<Props>> =
  Input extends unknown
    ? Omit<Input, 'children'> & {
        children: (controller: KitRefController<Props>) => Props['children']
      }
    : never

export type KitGenericComponent<Family extends KitGenericProps, StyleTokens, Definition> = (
  Family extends KitKeyedProps
    ? {
        <Item, Key extends KitInputKey = keyof Item & KitInputKey>(
          props: KitInputProps<KitGenericPropsAt<Family, Item, Key>>,
        ): JSX.Element
      }
    : (Definition extends { children: 'only-through-prop' }
      ? {}
      : {
          <Item extends Family['item'] = KitDefaultItem<Family>>(
            props: KitFunctionChildrenInput<KitGenericPropsAt<Family, Item>> & KitGenericHostInput<Family, Item>,
          ): JSX.Element
        }) & {
        <Item extends Family['item'] = KitDefaultItem<Family>>(
          props: KitInputProps<KitGenericPropsAt<Family, Item>> & KitGenericHostInput<Family, Item>,
        ): JSX.Element
      }
) & KitRegistryBinding<ControllerRegistry<{
  controller: UnspecifiedKitController
  $styleTokens: StyleTokens
}>>

// =============================================================================
// 组件定义与创建
// =============================================================================

/** 核心读取的 source 字段已由实例入口归一为 State，其余字段保留声明契约。 */
type KitRenderProps<Props, Definition extends PropsDefinition<Props>> = Omit<{
  [Key in keyof Props]: Definition[Key] extends 'source'
    ? State<Val<Props[Key]>>
    : Props[Key]
}, 'ref'>

/** 组件创建时固定的定义事实，与每个实例传入的 Props 分开。 */
export interface KitOptionsConfig<Props extends object = object> {
  props: Props
  propDefinition: PropsDefinition<Props>
  $styleTokens?: unknown
}

/** 定义输入读取与根样式解释，样式 Token 集合缺省为 undefined。 */
export type KitOptions<
  Config extends KitOptionsConfig & {
    propDefinition: PropsDefinition<Config['props']>
  },
> = {
  /** 覆盖全部 Props 的读取协议，包括公共字段；ref 固定为 only-through-prop。 */
  propDefinition: Config['propDefinition']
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

type KitDefinitionOptions<
  Props extends object,
  Definition extends PropsDefinition<Props>,
  StyleTokens,
> = KitOptions<{
  props: Omit<Props, 'ref'>
  propDefinition: Definition
  $styleTokens: StyleTokens
}>

type KitRenderer<Props, Controller, Definition extends PropsDefinition<Props>> = (
  props: KitRenderProps<Props, Definition>,
  context: KitComponentContext<Omit<Controller, 'props'>>,
) => JSX.Element

/**
 * 将组件定义和核心渲染函数组合为组件入口，并提供已登记的实例集合。
 *
 * 普通定义从 ref 取得实例类型。泛型定义在 render 上直接声明业务关联。
 * options 固定身份、字段读取与样式解释；render 创建实例内容，并在返回前交付已声明的业务能力。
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
 * type FlexPropDefinition = KitPropDefinition<{}>
 * const flexPropDefinition: FlexPropDefinition = {
 *   ...kitPropDefinition,
 * }
 * interface FlexController extends KitController<{ props: FlexProps }> {}
 * const Flex = kit<FlexProps, FlexPropDefinition>(
 *   { name: 'Flex', propDefinition: flexPropDefinition, $styleConfig: flexStyleConfig },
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
  Definition extends PropsDefinition<Props> & { ref: 'only-through-prop' },
  StyleTokens extends Record<string, Token> | undefined = undefined,
>(
  options: KitDefinitionOptions<Props, Definition, StyleTokens> & NoInfer<
    ValidKitOptions<{
      props: Props
      controller: KitRefController<Props>
      propDefinition: Definition
    }>
  >,
  render: KitRenderer<Props, KitRefController<Props>, Definition>,
): KitComponent<{
  props: NoInfer<Props>
  controller: KitRefController<NoInfer<Props>>
  $styleTokens: StyleTokens
}>

/** 让 TypeScript 直接传播 render 的业务泛型，字段表不反向推导业务类型。 */
export function kit<
  Props extends object,
  const Fields extends Record<string, string>,
  ControllerChildren extends boolean = true,
>(
  options: Omit<
    KitDefinitionOptions<Fields, PropsDefinition<Fields>, undefined>,
    'propDefinition' | 'controllerChildren' | '$styleConfig'
  > & NoInfer<StyleRequirement<Props>> & {
    controllerChildren?: ControllerChildren
    propDefinition: Fields & { ref?: never } &
      Record<Exclude<keyof NoInfer<Props>, keyof KitBasePropDefinition>, string> &
      (ControllerChildren extends false ? { children: string } : {})
  },
  // 以 render 的声明为准校验字段名。多写字段时无法确定核心输入，拒绝调用。
  // 对明确标记 source 的字段只检查能否接收来源，避免对未确定的业务泛型反推 Val。
  render: (
    props: Props | NoInfer<keyof Fields extends keyof Props ? {
      [Key in keyof Props]: Key extends keyof Fields
        ? Fields[Key] extends 'source' ? PromiseLike<never> : Props[Key]
        : Props[Key]
    } : unknown>,
    context: KitComponentContext<Omit<KitRefController<Props>, 'props'>>,
  ) => JSX.Element,
): (props: KitInputProps<Props, ControllerChildren extends false ? never : KitRefController<Props>>) => JSX.Element
/** @deprecated 省略 Controller 类型参数，直接沿用 Props 的 ref 声明。 */
export function kit<
  Props extends ComponentIdentityMarkerDisplayProps & Pick<PivProps, 'label'>,
  Controller extends { props: object },
  Definition extends PropsDefinition<Props> & { ref: 'only-through-prop' },
  StyleTokens extends Record<string, Token> | undefined = undefined,
>(
  options: KitDefinitionOptions<Props, Definition, StyleTokens> & NoInfer<
    ValidKitOptions<{
      props: Props
      controller: Controller
      propDefinition: Definition
    }>
  >,
  render: KitRenderer<Props, Controller, Definition>,
): KitComponent<{
  props: Props
  controller: Controller
  $styleTokens: StyleTokens
}>
/** @deprecated 使用自有字段表，并在 render 上直接声明泛型。 */
export function kit<
  Family extends KitGenericProps,
  Definition extends PropsDefinition<KitGenericBaseProps<Family>> & { ref: 'only-through-prop' },
  StyleTokens extends Record<string, Token> | undefined = undefined,
>(
  options: KitDefinitionOptions<KitGenericBaseProps<Family>, Definition, StyleTokens> & NoInfer<
    ValidKitOptions<{
      props: KitGenericBaseProps<Family>
      controller: KitRefController<KitGenericBaseProps<Family>>
      propDefinition: Definition
    }>
  >,
  render: KitRenderer<KitGenericBaseProps<Family>, KitRefController<KitGenericBaseProps<Family>>, Definition>,
): KitGenericComponent<Family, StyleTokens, Definition>
export function kit<
  Props extends ComponentIdentityMarkerDisplayProps & Pick<PivProps, 'label'>,
  Controller extends { props: object },
  Definition extends PropsDefinition<Props> & { ref: 'only-through-prop' },
  StyleTokens extends Record<string, Token> | undefined = undefined,
>(
  options: Omit<KitDefinitionOptions<Props, Definition, StyleTokens>, 'controllerChildren'> & { controllerChildren?: boolean },
  render: KitRenderer<Props, Controller, Definition>,
) {
  // 旧组件传入含 ref 的完整表，迁移期间仅这类定义沿用旧的回调选择规则。
  const legacy = Object.hasOwn(options.propDefinition, 'ref')
  const controllerChildren = options.controllerChildren ??
    !(legacy && Reflect.get(options.propDefinition, 'children') === 'only-through-prop')

  // 组件自有字段覆盖公共读取方式，整份定义只在构造时组合一次。
  if (!legacy)
    options = { ...options, propDefinition: { ...kitPropDefinition, ...options.propDefinition } }
  for (const [key, mode] of Object.entries(options.propDefinition)) {
    if (mode !== 'source' && mode !== 'tracked-value' && mode !== 'untracked-value' && mode !== 'only-through-prop')
      throw new TypeError(`组件 ${options.name} 字段 ${key} 的读取模式无效：${String(mode)}`)
  }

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
    let getControllerPropState: (key: keyof Props) => unknown
    const controller = { props: (key: keyof Props) => getControllerPropState(key) } as Controller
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
      const renderControllerChildren = isFunction(directChildValue) ? directChildValue : undefined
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
        getPropStateProxy,
        markerProps,
      } = createKitProps<Props, Definition>(
        renderControllerChildren ? bindControllerToChildren(renderControllerChildren) : rawProps,
        options,
      )
      getControllerPropState = getPropStateProxy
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
        // 定义端静态约束保证读取结果符合组件 Props；泛型函数体不保留这份条件类型证明。
        const content = render(renderProps as KitRenderProps<Props, Definition>, renderContext)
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

/** 四项约束共同验证定义与公开契约一致；只接受已有声明，不参与推断或运行。 */
type ValidKitOptions<
  Config extends {
    props: object
    controller: unknown
    propDefinition: PropsDefinition<Config['props']>
  },
> =
  // 字段表不能带入 Props 以外的字段。
  (Exclude<keyof Config['propDefinition'], keyof Config['props']> extends never
    ? unknown
    : never) &
    // 按字段定义交付给组件的值仍须满足其 Props 契约。
    (ControlledProps<
      Omit<Config['props'], 'ref'>,
      Config['propDefinition']
    > extends Omit<Config['props'], 'ref'>
      ? unknown
      : never) &
    // 实际生成的控制字段与业务能力必须满足公开 Controller。
    (KitController<{
      props: Config['props']
      propDefinition: Config['propDefinition']
      controllerMembers: Omit<Config['controller'], 'props'>
    }> extends Config['controller']
      ? unknown
      : never) &
    // 比较 ref 接收的负载，避免函数参数的双变规则放过不匹配的 Controller。
    ('ref' extends keyof Config['props']
      ? NonNullable<Config['props']['ref']> extends RefReceiver<
          infer ExpectedController
        >
        ? Config['controller'] extends ExpectedController
          ? unknown
          : never
        : never
      : never)

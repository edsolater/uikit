/**
 * 创建当前组件实例的 Kit Props。
 *
 * 统一处理补充声明、样式配置与按字段启用的输入控制。
 *
 * 组件核心拿到可直接使用的 Props，无需自行组合这些步骤。
 */
import type { PivProps } from '../../Piv/Piv'
import type { ComponentIdentityMarkerDisplayProps } from './ComponentIdentityMarker/ComponentIdentityMarker'
import {
  createVariantInputRules,
  type VariantPropsGroup,
} from '../../kits/utils/parseVariantProps'
import { pivPropAccumulation } from '../../Piv/plugin/mergePivProps'
import {
  createPropsController,
  type PropsDefinition,
  type PropsControllerOptions,
} from '../propDefinition'
import { parseStyleConfigProps } from '../parseStyleConfigProps'
import { createPropsDeclaration } from '../propsDeclaration/shadowProps'

/** 组件定义中的输入规则。 */
interface ComponentPropsOptions<
  Props extends object,
  Definition extends PropsDefinition<Props>,
> {
  propDefinition: Definition
  variantGroups?: readonly Pick<VariantPropsGroup, 'groupName' | 'candidates'>[]
  $styleConfig?: object
}

/**
 * 按组件定义处理本次原始 Props，保留补充来源与属性的持续更新。
 * 核心读取和 Controller 查询共用字段来源，取得 Controller 本身不准备字段。
 * 结构查看可以借读 label 和 descriptionDisplay，不认领这些字段。
 * 定义了样式解释器时，样式配置留在本层解释，不再自动交给下层重复处理。
 *
 * @see [createKitProps 的浅加工边界](./docs/createKitProps的职责.md)
 */
export function createKitProps<
  Props extends ComponentIdentityMarkerDisplayProps & Pick<PivProps, 'label'>,
  Definition extends PropsDefinition<Props>,
>(rawProps: Props, options: ComponentPropsOptions<Props, Definition>) {
  // 合并补充声明，再将样式快捷字段归入配置。
  const declarations = createPropsDeclaration(rawProps, {
    accumulate: pivPropAccumulation,
  })
  const normalizedProps = parseStyleConfigProps(declarations.resolvedProps)

  // 缺省 Variant 分组与核心字段视图从创建时就共享来源。
  const propViews = createPropsController(normalizedProps, options.propDefinition, {
    declaration: declarations,
    ...(options.variantGroups
      ? createVariantInputRules(options.variantGroups, normalizedProps)
      : {}),
  } as PropsControllerOptions<Props, Definition>)

  // 先接回处理后的 shadowProps/use，使 Controller 的修改也能参与合并。
  declarations.connectSupplementalProps(propViews.props)

  // 包装核心读取，在之后取字段时登记使用，供后续组件接收尚未使用的声明。
  const props = declarations.markUsedOnRead(propViews.props)

  // 当前根已经取得样式配置，避免后续层重复解释。
  if (options.$styleConfig) declarations.claim('$styleConfig')

  // 结构查看只在需要时取显示字段，不占用核心尚未使用的字段。
  const markerProps = {
    get label() {
      return propViews.readProp('label')
    },
    get descriptionDisplay() {
      return propViews.readProp('descriptionDisplay')
    },
  }

  return { props, getPropStateProxy: propViews.getPropState, markerProps }
}

/** @deprecated 新的实例入口使用 createKitProps。 */
export function prepareComponentProps<
  Props extends ComponentIdentityMarkerDisplayProps & Pick<PivProps, 'label'>,
  Definition extends PropsDefinition<Props>,
>(rawProps: Props, options: ComponentPropsOptions<Props, Definition>) {
  const { props, getPropStateProxy, markerProps } = createKitProps(rawProps, options)
  return { props, getPropState: getPropStateProxy, markerProps }
}

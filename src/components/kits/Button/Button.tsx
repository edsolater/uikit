/**
 * Button 是执行单个界面动作的基础按钮。
 *
 * 呈现动作内容、外观、强调程度、语气、尺寸与外部状态，并保留原生按钮行为。
 *
 * 让动作触发与业务流程、表单编排和状态来源分开；导航交给 Link。
 *
 * 组件选择规则见 [Button 设计规格](./Button.spec.md)。
 * 稳定语义见 [Button 基础组件 Guide](../../../../docs/guide/Button基础组件.md)。
 */
import { source, val } from '@/foundation'
import { contextEmphasis, contextSize, declareTokenStyles } from '@/style-system'
import { kit } from '../../tools/kit'
import { clickable } from '../../plugins/kits/clickable/clickable'
import { Piv } from '../../Piv/Piv'
import { createVariantPropsParser } from '../utils/parseVariantProps'
import { createStatusPropsParser } from '../utils/parseStatusProps'
import {
  componentName,
  buttonStatusCandidates,
  buttonVariantGroups,
  type ButtonProps,
} from './Button.prop'
import { buttonMapping } from './Button.mapping'
import * as buttonStyle from './Button.style'

const { buttonStyleConfig, ...ButtonStyleTokens } = buttonStyle
export { ButtonStyleTokens }

/**
 * 将按钮的外观分类转换为节点声明，保留同组描述的互斥关系。
 */
const parseVariantProps = createVariantPropsParser(
  buttonVariantGroups,
  buttonMapping,
)

/**
 * 把状态 Source 接到 disabled 和 aria-busy，使节点随状态更新。
 */
const parseStatusProps = createStatusPropsParser({
  candidates: buttonStatusCandidates,
  // 同步按钮的禁用和忙碌状态
  effect: ({ loading, disabled }) => ({
    htmlProps: {
      disabled,
      'aria-busy': loading,
    },
  }),
})

/**
 * 呈现可执行动作，按外观和状态输入更新按钮。
 * 用户执行动作时交付 onClick，原生节点声明沿用 Piv 契约。
 */
export const Button = kit<ButtonProps>(
  {
    name: componentName,
    componentDescription: '执行动作',
    variantGroups: buttonVariantGroups,
    $styleConfig: buttonStyleConfig,
  },
  // 按外观和交互状态渲染按钮
  (props, { name, exposeController }) => {
    // 解析分类与状态，向外提供状态操作。
    const { selectedVariants, effectResult: variantEffectResultProps } = parseVariantProps(props)
    const { statusSources, effectResult: statusEffectResultProps, controller } =
      parseStatusProps(props)
    exposeController(controller)

    // 剩余声明自动下传，解析产物显式补到同一个按钮节点。
    return (
      <Piv
        as="button"
        shadowProps={[
          props,
          ...variantEffectResultProps,
          ...statusEffectResultProps,
        ]}
        class={name}
        style={declareTokenStyles({
          appearance: selectedVariants.appearance,
          size: source(selectedVariants.size, size => size ?? contextSize.default),
          emphasis: source(selectedVariants.emphasis, emphasis => emphasis ?? contextEmphasis.default),
          tone: selectedVariants.tone,
          loading: source(statusSources.loading, busy => busy ? 1 : 0),
          // 解除覆盖后由浏览器判断原生禁用，包括禁用的 fieldset。
          disabled: source(statusSources.disabled, disabled => disabled ? 1 : undefined),
        })}
        use={clickable()}
        on={{ click: val(props.onClick) }}
      >
        {props.children}
      </Piv>
    )
  },
)

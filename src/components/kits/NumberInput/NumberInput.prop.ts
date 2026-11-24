/**
 * NumberInput 的输入与实例控制契约。
 *
 * 分别声明编辑值、验证约束、背景调值范围和回调。
 *
 * 让业务值的持有者与输入框的交互过程保持独立。
 */
import type { Source } from '@/foundation'
import { kitPropDefinition, type KitController, type KitPropDefinition, type KitProps } from '../../tools/kit'
import type { NumberInputStep } from './numeric-control'

/** 定位框与组件根使用的统一身份。 */
export const componentName = 'NumberInput'

/** 三种整数约束分别接受正数、非负数和负数。 */
export type NumberInputMode = 'positive' | 'natural' | 'negative'

/** 数字编辑、验证、背景调值和提交的公开声明。 */
export type NumberInputProps = KitProps<{ controller: NumberInputController }> & {
  /** 默认宽度、紧凑宽度或填满已分配宽度。 */
  size?: Source<'standard' | 'compact' | 'fluid' | undefined>
  /** 调用方持有的数字串，空串表示未填写。 */
  value: Source<string>
  /** 原生有效值的下界。 */
  min?: Source<number | undefined>
  /** 原生有效值的上界。 */
  max?: Source<number | undefined>
  /** 背景调值的下界，独立于手输验证范围。 */
  sliderMin?: Source<number | undefined>
  /** 背景调值的上界，独立于手输验证范围。 */
  sliderMax?: Source<number | undefined>
  /** 可选整数模式。 */
  mode?: Source<NumberInputMode | undefined>
  /** 拖动、上下方向键和滚轮共用的步长，可显式覆盖修饰键的默认倍率。 */
  step?: Source<NumberInputStep | undefined>
  /** 原生箭头步进和步长验证；整数模式始终使用 1。 */
  inputStep?: Source<number | 'any' | undefined>
  /** 使用原始数字串进行额外验证的正则。 */
  pattern?: Source<RegExp | undefined>
  /** 结合数字与原始文本执行额外验证。 */
  acceptValue?: Source<((value: number, text: string) => boolean) | undefined>
  /** 默认显示背景进度且允许在输入框上拖动，显式 false 时关闭。 */
  showSlider?: Source<boolean | undefined>
  /** 空串是否欠缺必填内容。 */
  required?: Source<boolean | undefined>
  /** 停止编辑和调值。 */
  disabled?: Source<boolean | undefined>
  /** 未显式关闭时，离开输入框会尝试提交。 */
  commitOnBlur?: Source<boolean | undefined>
  /** 接收真实数字输入节点。 */
  inputRef?: (input: HTMLInputElement) => void
  /** 仅改变未聚焦时显示的数字串。 */
  formatValue?: Source<((value: string) => string) | undefined>
  /** 取得用户编辑值与当前有效性，由调用方决定是否写回来源。 */
  onInput: (value: string, valid: boolean) => void
  /** 取得通过校验并完成提交的数字串。 */
  onCommit?: (value: string) => void
}

/** 直接消费的值与校验、格式化配置保留来源，回调函数作为数据交给业务动作。 */
const numberInputOwnPropDefinition = {
  size: 'source',
  value: 'source',
  min: 'tracked-value',
  max: 'tracked-value',
  sliderMin: 'tracked-value',
  sliderMax: 'tracked-value',
  mode: 'tracked-value',
  step: 'tracked-value',
  inputStep: 'source',
  pattern: 'source',
  acceptValue: 'source',
  showSlider: 'source',
  required: 'source',
  disabled: 'source',
  commitOnBlur: 'tracked-value',
  inputRef: 'only-through-prop',
  formatValue: 'source',
  onInput: 'only-through-prop',
  onCommit: 'only-through-prop',
} as const

/** 组件的公共字段协议与数字编辑声明。 */
export type NumberInputPropDefinition = KitPropDefinition<typeof numberInputOwnPropDefinition>

/** 组件绑定与 Controller 共用的完整字段定义。 */
export const numberInputPropDefinition: NumberInputPropDefinition = {
  ...kitPropDefinition,
  ...numberInputOwnPropDefinition,
}

/** 修改当前实例的输入声明，写入不回传调用者的 State；校验与格式化函数可随配置替换。 */
export type NumberInputController = KitController<{
  props: NumberInputProps
  propDefinition: NumberInputPropDefinition
}>

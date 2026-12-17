/** Value 的子值、格式选项及实例控制契约。 */
import type { Source } from '@/foundation'
import { kitPropDefinition, type KitController, type KitGenericProps, type KitPropDefinition, type KitProps } from '../../tools/kit'
import type { JSXable } from '../../tools/toJSX'
import type { TextStyleConfig } from '../Text/Text.style'

/** 组件身份用于根节点和结构查看。 */
export const componentName = 'Value'

/** 标量可按实际类型显示，或显式选择一种转换。 */
export type ValueKind = 'number' | 'string' | 'boolean' | 'date'

/** 允许省略转换方式，或只提供一个显式模式。 */
type ValueKindProps = { [Kind in ValueKind]?: never } | {
  [Kind in ValueKind]: { [Other in Exclude<ValueKind, Kind>]?: never } &
    { [Selected in Kind]: boolean }
}[ValueKind]

/** 检查读取后的原值，命中后返回应插入 Value 的内容。 */
export interface ValueRenderRule<ValueType = unknown> {
  when: (value: ValueType) => boolean
  render: (value: ValueType) => JSXable
}

/** 子内容是唯一的数据输入，格式选项可随各自 Source 更新。 */
export type ValueProps<ValueType = unknown> = Omit<KitProps<{
  controller: ValueController
  domTag: 'span'
  $styleConfig: TextStyleConfig
}>, 'children'> & {
  /** 省略或传入空值时显示斜杠。 */
  children?: Source<ValueType>
  /** 按声明顺序匹配原值。首个命中的结果直接显示，允许返回空内容。 */
  render?: Source<readonly ValueRenderRule<NoInfer<ValueType>>[] | undefined>
  /** 数字以比值为输入，启用后以百分比显示。 */
  percent?: Source<boolean | undefined>
  /** 固定显示的数字有效位数，默认三位。 */
  significantDigits?: Source<number | undefined>
  /** 日期格式，默认 YYYY-MM-DD HH:mm:ss，使用本地时区。 */
  dateFormat?: Source<string | undefined>
  /** 文本保留的字符数，超出时加省略号。 */
  maxLength?: Source<number | undefined>
} & ValueKindProps

/** 格式参数保留来源，子内容沿用 Kit 通用读取协议。 */
const valueOwnPropDefinition = {
  render: 'source',
  number: 'tracked-value',
  string: 'tracked-value',
  boolean: 'tracked-value',
  date: 'tracked-value',
  percent: 'source',
  significantDigits: 'source',
  dateFormat: 'source',
  maxLength: 'source',
} as const

/** Value 的完整运行时字段协议。 */
export const valuePropDefinition: KitPropDefinition<typeof valueOwnPropDefinition> = {
  ...kitPropDefinition,
  ...valueOwnPropDefinition,
}

/** 控制子值及当前实例声明的格式选项。 */
export interface ValueController extends KitController<{
  props: ValueProps
  propDefinition: typeof valuePropDefinition
}> {}

/** 使用每次调用交付的子值类型约束自定义规则。 */
export interface ValueInput extends KitGenericProps {
  props: ValueProps<this['item']>
}

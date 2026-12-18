/** Value 的子值、格式选项及实例控制契约。 */
import { type KitController, type KitProps } from '../../tools/kit'
import type { JSXable } from '../../tools/toJSX'
import type { TextStyleConfig } from '../Text/Text.style'

/** 组件身份用于根节点和结构查看。 */
export const componentName = 'Value'

/** 标量可按实际类型显示，或显式选择一种转换。 */
export type ValueKind = 'number' | 'string' | 'boolean' | 'date'

/** 允许省略转换方式，或只提供一个显式模式。 */
type ValueKindProps = {
  [Kind in ValueKind]: { [Selected in Kind]?: boolean }
}[ValueKind]

/** 检查读取后的原值，命中后返回应插入 Value 的内容。 */
export interface ValueRenderRule<ValueType = unknown> {
  /**
   * 判断是否选用这个分支。
   * @param value - 当前值
   * @returns 命中分支时为真
   */
  when: (value: ValueType) => boolean
  /**
   * 生成分支内容。
   * @param value - 命中分支的值
   * @returns 要显示的内容
   */
  render: (value: ValueType) => JSXable
}

/** 子内容是唯一的数据输入，格式选项可随各自 Source 更新。 */
export type ValueProps<ValueType = unknown> = KitProps<{
  controller: ValueController<ValueType>
  domTag: 'span'
  $styleConfig: TextStyleConfig
  /** 自定义规则未命中时，缺值或传入 null 都显示斜杠。 */
  children?: ValueType
  props: ValueKindProps & {
    /** 按声明顺序匹配原值。首个命中的结果直接显示，允许返回空内容。 */
    render?: readonly ValueRenderRule<NoInfer<ValueType>>[]
    /** 数字以比值为输入，启用后以百分比显示。 */
    percent?: boolean
    /** 固定显示的数字有效位数，默认三位。 */
    significantDigits?: number
    /** 日期格式，默认 YYYY-MM-DD HH:mm:ss，使用本地时区。 */
    dateFormat?: string
    /** 最多保留的 UTF-16 码元数，超出时另加省略号。 */
    maxLength?: number
  }
}>

/** 控制子值及当前实例声明的格式选项。 */
export interface ValueController<ValueType = unknown> extends KitController<{ props: ValueProps<ValueType> }> {}

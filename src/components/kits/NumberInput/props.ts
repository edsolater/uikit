/**
 * NumberInput 的输入与实例控制契约。
 *
 * 分别声明编辑值、验证约束、背景调值范围和回调。
 *
 * 让业务值的持有者与输入框的交互过程保持独立。
 */
import { type KitController, type KitProps } from '../../tools/kit'
import type { FocusableController } from '../../plugins/kits/focusable/focusable'
import type { NumberInputStep } from './numeric-control'

/** 定位框与组件根使用的统一身份。 */
export const componentName = 'NumberInput'

/** 三种整数约束分别接受正数、非负数和负数。 */
export type NumberInputMode = 'positive' | 'natural' | 'negative'

/** 数字编辑、验证、背景调值和提交的公开声明。 */
export type NumberInputProps = KitProps<{
  controller: NumberInputController
  props: {
    /** 默认宽度、紧凑宽度或填满已分配宽度。 */
    size?: 'standard' | 'compact' | 'fluid'
    /** 必填。调用方持有的数字串，空串表示未填写。 */
    value: string
    /** 原生有效值的下界。 */
    min?: number
    /** 原生有效值的上界。 */
    max?: number
    /** 背景调值的下界，独立于手输验证范围。 */
    sliderMin?: number
    /** 背景调值的上界，独立于手输验证范围。 */
    sliderMax?: number
    /** 可选整数模式。 */
    mode?: NumberInputMode
    /** 拖动、上下方向键和滚轮共用的步长，可显式覆盖修饰键的默认倍率。 */
    step?: NumberInputStep
    /** 原生箭头步进和步长验证；整数模式始终使用 1。 */
    inputStep?: number | 'any'
    /** 使用原始数字串进行额外验证的正则。 */
    pattern?: RegExp
    /**
     * 结合数字与原始文本执行额外验证。
     * @param value - 解析出的数字
     * @param text - 用户输入的原文
     * @returns 允许该输入时为真
     */
    acceptValue?: (value: number, text: string) => boolean
    /** 默认显示背景进度且允许在输入框上拖动，显式 false 时关闭。 */
    showSlider?: boolean
    /** 是否必填，开启后空串不能通过校验。 */
    required?: boolean
    /** 停止编辑和调值。 */
    disabled?: boolean
    /** 未显式关闭时，离开输入框会尝试提交。 */
    commitOnBlur?: boolean
    /**
     * 接收真实数字输入节点。
     * @param input - 实际接收输入的节点
     */
    inputRef?: (input: HTMLInputElement) => void
    /**
     * 格式化失焦后的显示值。
     * @param value - 当前数字串
     * @returns 未聚焦时显示的文本
     */
    formatValue?: (value: string) => string
    /**
     * 接收用户编辑结果，由调用方决定是否写回。
     * @param value - 编辑中的数字串
     * @param valid - 当前输入是否有效
     */
    onInput: (value: string, valid: boolean) => void
    /**
     * 查看拖动中的临时数值，取消时传入 undefined。松手仍通过 onInput 和 onCommit 提交。
     * @param value - 当前拖动预览的数字串
     */
    onDragPreview?: (value: string | undefined) => void
    /**
     * 提交已通过校验的输入。
     * @param value - 提交的数字串
     */
    onCommit?: (value: string) => void
  }
}>

/** 修改当前实例的输入声明，校验与格式化函数可随配置替换。 */
export interface NumberInputController extends KitController<{ props: NumberInputProps }>, Pick<FocusableController, 'focus' | 'blur'> {
  /** 按当前步长增加一次，不超过可调范围。 */
  stepUp(): void
  /** 按当前步长减少一次，不低于可调范围。 */
  stepDown(): void
  /** 校验当前草稿，成功时通知提交。 */
  commit(): void
}

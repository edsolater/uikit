/**
 * Checkbox 的输入与实例控制声明。
 *
 * 组合公共原生声明与本组件业务输入，明确动态来源的消费方式。
 *
 * 让公开契约独立于渲染实现，相关字段和控制声明在同一处维护。
 */
import {
  type KitProps,
  type KitController,
} from '../../tools/kit'
import type { JSXable } from '../../tools/toJSX'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Checkbox'

/** Checkbox 的公共声明与自有业务输入。 */
export type CheckboxProps = KitProps<{
  controller: CheckboxController
  props: {
    name?: string
    /** 必填。当前勾选状态。 */
    checked: boolean
    /** 必填。复选框的可见名称。 */
    label: string
    tooltip?: JSXable
    disabled?: boolean
    required?: boolean
    /**
     * 通知勾选变化。
     * @param checked - 变化后的勾选状态
     */
    onChange?: (checked: boolean) => void
  }
}>

/** Checkbox 的输入干预入口。 */
export interface CheckboxController extends KitController<{ props: CheckboxProps }> {
  /** 按当前勾选来源请求切换，交由 onChange 更新业务值。 */
  toggle(): void
}

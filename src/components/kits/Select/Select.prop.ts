/**
 * Select 的输入与实例控制声明。
 *
 * 组合公共原生声明与本组件业务输入，明确动态来源的消费方式。
 *
 * 让公开契约独立于渲染实现，相关字段和控制声明在同一处维护。
 */
import {
  type KitProps,
  type KitController,
} from '../../tools/kit'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Select'

/** Select 的公共声明与自有业务输入。 */
export type SelectProps = KitProps<{
  controller: SelectController
  domTag: 'select'
  props: {
    name?: string
    /** 必填。所选项的值。 */
    value: string
    /** 必填。可由补充声明提供。value 标识选项，同值的新文字更新原节点。 */
    options: { value: string; label: string }[]
    disabled?: boolean
    required?: boolean
    /**
     * 通知选择变化。
     * @param value - 新选中的值
     */
    onChange?: (value: string) => void
  }
}>

/** Select 的输入干预入口。 */
export interface SelectController extends KitController<{ props: SelectProps }> {
  /**
   * 请求切换选项，通过 onChange 通知调用方更新受控值。
   * @param value - 目标选项的值。已选中、选项不存在或控件禁用时不通知
   */
  select(value: string): void
}

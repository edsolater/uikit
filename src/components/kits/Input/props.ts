/**
 * Input 的输入与实例控制声明。
 *
 * 组合公共原生声明与本组件业务输入，明确动态来源的消费方式。
 *
 * 让公开契约独立于渲染实现，相关字段和控制声明在同一处维护。
 */
import {
  type KitProps,
  type KitController,
} from '../../tools/kit'
import {
  type InputValidityProps,
} from './validity.prop'
import type { FocusableController } from '../../plugins/kits/focusable/focusable'
import type { StatusController } from '../utils/parseStatusProps'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Input'

/** Input 的公共声明与自有业务输入。 */
export type InputProps = KitProps<{
  controller: InputController
  domTag: 'input'
  props: InputValidityProps & {
    /** 原生输入类型；省略时为单行文字。 */
    type?: 'text' | 'color'
  }
}>

/** Input 的输入干预与业务状态入口。 */
export interface InputController
  extends
    KitController<{ props: InputProps }>,
    StatusController<'invalid'>,
    Pick<FocusableController, 'focus' | 'blur'> {}

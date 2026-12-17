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
import type { Source } from '@/foundation'
import type { LabelProps } from '../Label/Label.prop'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Checkbox'

/** Checkbox 的公共声明与自有业务输入。 */
export type CheckboxProps = Omit<
  KitProps<{ props: CheckboxProps; controller: CheckboxController }>,
  'label'
> & {
  name?: Source<string | undefined>
  checked: Source<boolean>
  label: Source<string>
  tooltip?: LabelProps['tooltip']
  disabled?: Source<boolean | undefined>
  required?: Source<boolean | undefined>
  onChange?: Source<((checked: boolean) => void) | undefined>
}

/** Checkbox 的输入干预入口。 */
export interface CheckboxController extends KitController<{ props: CheckboxProps }> {}

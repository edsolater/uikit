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
import type { Source } from '@/foundation'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Select'

/** Select 的公共声明与自有业务输入。 */
export type SelectProps = KitProps<{
  props: SelectProps
  controller: SelectController
  domTag: 'select'
}> & {
  name?: Source<string | undefined>
  value: Source<string>
  /** 可由补充声明提供。value 标识选项，同值的新文字更新原节点。 */
  options?: Source<{ value: string; label: string }[]>
  disabled?: Source<boolean | undefined>
  required?: Source<boolean | undefined>
  onChange?: Source<((value: string) => void) | undefined>
}

/** Select 的输入干预入口。 */
export interface SelectController extends KitController<{ props: SelectProps }> {}

/**
 * TextArea 的输入与实例控制声明。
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
export const componentName = 'TextArea'

/** TextArea 的公共声明与自有业务输入。 */
export type TextAreaProps = KitProps<{
  props: TextAreaProps
  controller: TextAreaController
  domTag: 'textarea'
}> & {
  name?: Source<string | undefined>
  /** 允许由补充声明提供，原生编辑框读取时必须有值。 */
  value?: Source<string>
  placeholder?: Source<string | undefined>
  disabled?: Source<boolean | undefined>
  required?: Source<boolean | undefined>
  rows?: Source<number | undefined>
  onInput?: Source<((value: string) => void) | undefined>
}

/** TextArea 的输入干预入口。 */
export interface TextAreaController extends KitController<{ props: TextAreaProps }> {}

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

import type { FocusableController } from '../../plugins/kits/focusable/focusable'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'TextArea'

/** TextArea 的公共声明与自有业务输入。 */
export type TextAreaProps = KitProps<{
  controller: TextAreaController
  domTag: 'textarea'
  props: {
    name?: string
    /** 必填。允许由补充声明提供，原生编辑框读取时必须有值。 */
    value: string
    placeholder?: string
    disabled?: boolean
    required?: boolean
    rows?: number
    /**
     * 接收文本变化。
     * @param value - 编辑后的文本
     */
    onInput?: (value: string) => void
  }
}>

/** TextArea 的输入干预入口。 */
export interface TextAreaController extends KitController<{ props: TextAreaProps }>, Pick<FocusableController, 'focus' | 'blur'> {}

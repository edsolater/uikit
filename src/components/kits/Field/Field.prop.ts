/**
 * Field 的输入、字段协议与实例控制声明。
 *
 * 组织字段内容，由同一 ID 连接标题和控件。
 *
 * 字段实现组合 Flow 与 Label，各基础组件保留自己的布局和样式。
 */
import type { Source } from '@/foundation'

import {
  kitPropDefinition,
  type KitProps,
  type KitPropDefinition,
  type KitController,
} from '../../tools/kit'
import type { LabelProps } from '../Label/Label.prop'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Field'

/** Field 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type FieldProps = Omit<
  KitProps<{ controller: FieldController }>,
  'label'
> & {
  /** 提供默认可见标题；使用自定义 Label 时省略。 */
  label?: Source<string | undefined>
  tooltip?: LabelProps['tooltip']
}

/** 自有输入的读取方式；公共字段沿用 Kit 协议。 */
const fieldOwnPropDefinition = {
  tooltip: 'tracked-value',
} as const

/** 自有读取模式与公共协议共同组成完整字段契约。 */
export type FieldPropDefinition = KitPropDefinition<
  typeof fieldOwnPropDefinition
>

/** 与类型契约对应的完整运行时字段定义。 */
export const fieldPropDefinition: FieldPropDefinition = {
  ...kitPropDefinition,
  ...fieldOwnPropDefinition,
}

/** 提供字段身份及公共输入控制。 */
export interface FieldController extends KitController<{
  props: FieldProps
  propDefinition: FieldPropDefinition
}> {
  /** 标题与控件共用的实际身份来源。 */
  readonly id: Source<string | undefined>
}

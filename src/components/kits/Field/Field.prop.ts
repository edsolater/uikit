/**
 * Field 的输入与实例控制声明。
 *
 * 组织字段内容，由同一 ID 连接标题和控件。
 *
 * 字段实现组合 Flex 与 Label，各基础组件保留自己的布局和样式。
 */
import type { Source } from '@/foundation'

import {
  type KitProps,
  type KitController,
} from '../../tools/kit'
import type { LabelProps } from '../Label/Label.prop'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Field'

/** Field 的公共输入与自有信息；引用接收器由 Kit 统一提供。 */
export type FieldProps = Omit<
  KitProps<{ props: FieldProps; controller: FieldController }>,
  'label'
> & {
  /** 提供默认可见标题；使用自定义 Label 时省略。 */
  label?: Source<string | undefined>
  tooltip?: LabelProps['tooltip']
}

/** 提供字段身份及公共输入控制。 */
export interface FieldController extends KitController<{ props: FieldProps }> {
  /** 标题与控件共用的实际身份来源。 */
  readonly id: Source<string | undefined>
}

/**
 * Database 当前表格视图的输入契约。
 *
 * data 提供记录，columns 声明各列的表头、行内容和可选的阅读宽度倾向。
 *
 * 调用方可以为长描述或短读数选择合适的阅读空间，实际列宽由表格布局计算。
 */
import type { JSX, Source } from '@/foundation'
import {
  kitPropDefinition,
  type KitController,
  type KitInputProps,
  type KitProps,
} from '../../tools/kit'
import type { ControllerRegistry } from '../../tools/controllerRegistry'
import type { ControllerProps } from '../../tools/propDefinition'
import type { JSXable } from '../../tools/toJSX'

export const componentName = 'Database'

/** 列的理想阅读空间，auto 也是可响应式切换的显式值。 */
export type DatabaseWidth = 'auto' | 'compact' | 'wide'

/** 一项列定义同时控制表头、行内容及可选的宽度意图。 */
export interface DatabaseColumn<Row> {
  title: Source<JSXable>
  render: (row: Row, index: number) => JSXable
  $width?: Source<DatabaseWidth | undefined>
}

export type DatabaseProps<Row> = KitProps<{
  $styleConfig: {
    /** 整组列的默认理想宽度。省略和显式 auto 等价。 */
    $defaultItemWidth: DatabaseWidth
  }
  controller: DatabaseController<Row>
}> & {
  data: Source<Row[]>
  columns: Source<DatabaseColumn<Row>[]>
  /** 同组定义或说明，横跨全部列并允许自然折行。 */
  caption?: Source<JSXable>
}

export const databasePropDefinition = {
  ...kitPropDefinition,
  data: 'source',
  columns: 'source',
  caption: 'source',
} as const

export interface DatabaseController<Row> extends KitController<{
  props: DatabaseProps<Row>
  propDefinition: typeof databasePropDefinition
}> {}

export interface DatabaseComponent {
  <Row>(props: KitInputProps<DatabaseProps<Row>>): JSX.Element
  controllers: ControllerRegistry<{
    controller: { props: ControllerProps<Omit<DatabaseProps<unknown>, 'ref'>> }
  }>
}

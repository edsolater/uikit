/** Table 只接收二维坐标、渲染函数及显示和交互配置。 */
import { kitPropDefinition, type KitProps, type KitController } from '../../tools/kit'
import type { StyleConfigInputProps } from '../../tools/parseStyleConfigProps'
import type { PropDefinition } from '../../tools/propDefinition'
import type { Source } from '@/foundation'
import type { JSXable } from '../../tools/toJSX'
import type { TableStyleConfig } from './Table.style'

export const componentName = 'Table'
export type TableColumnKey = string | number
export type TableCellSelection = { rowIndex: number; columnKey: TableColumnKey }

export type TableProps = KitProps<{
  $styleConfig: TableStyleConfig
  controller: TableController
}> & {
  rowCount: Source<number>
  columnCount: Source<number>
  /** 默认按位置识别。可重排的行列由上层提供稳定身份。 */
  rowKey?: (index: number) => string
  /** 没有显式行键时，按身份值和出现次序复用行。 */
  rowIdentity?: (index: number) => unknown
  columnKey?: (index: number) => TableColumnKey
  renderHeader?: (column: number) => JSXable
  renderCell: (row: number, column: number) => JSXable
  cellTitle?: (row: number, column: number) => string | undefined
  cellIntensity?: (row: number, column: number) => number | null | undefined
  cellAriaLabel?: (row: number, column: number) => string | undefined
  selectableColumns?: Source<TableColumnKey[] | undefined>
  cellSelection?: Source<TableCellSelection | undefined>
  onCellSelect?: (cell: TableCellSelection & { rowKey: string }) => void
  virtual?: { key: string }
}

/** 组合组件可转交的表格配置，行列内容和坐标由组合组件提供。 */
export type TableSettings = StyleConfigInputProps<Pick<TableProps, '$styleConfig' | 'virtual'>>

export const propDefinition = {
  ...kitPropDefinition,
  rowCount: 'source',
  columnCount: 'source',
  rowKey: 'only-through-prop',
  rowIdentity: 'only-through-prop',
  columnKey: 'only-through-prop',
  renderHeader: 'only-through-prop',
  renderCell: 'only-through-prop',
  cellTitle: 'only-through-prop',
  cellIntensity: 'only-through-prop',
  cellAriaLabel: 'only-through-prop',
  selectableColumns: 'source',
  cellSelection: 'source',
  onCellSelect: 'only-through-prop',
  virtual: 'tracked-value',
} satisfies Record<string, PropDefinition>

export interface TableController extends KitController<{
  props: TableProps
  propDefinition: typeof propDefinition
}> {}

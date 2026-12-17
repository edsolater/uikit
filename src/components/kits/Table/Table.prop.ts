/** Table 只接收二维坐标、渲染函数及显示和交互配置。 */
import { type KitProps, type KitController } from '../../tools/kit'
import type { StyleConfigInputProps } from '../../tools/parseStyleConfigProps'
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
  rowKey?: Source<((index: number) => string) | undefined>
  /** 没有显式行键时，按身份值和出现次序复用行。 */
  rowIdentity?: Source<((index: number) => unknown) | undefined>
  columnKey?: Source<((index: number) => TableColumnKey) | undefined>
  renderHeader?: Source<((column: number) => JSXable) | undefined>
  renderCell: Source<(row: number, column: number) => JSXable>
  cellTitle?: Source<((row: number, column: number) => string | undefined) | undefined>
  cellIntensity?: Source<((row: number, column: number) => number | null | undefined) | undefined>
  cellAriaLabel?: Source<((row: number, column: number) => string | undefined) | undefined>
  selectableColumns?: Source<TableColumnKey[] | undefined>
  cellSelection?: Source<TableCellSelection | undefined>
  onCellSelect?: Source<((cell: TableCellSelection & { rowKey: string }) => void) | undefined>
  virtual?: Source<{ key: string } | undefined>
}

/** 组合组件可转交的表格配置，行列内容和坐标由组合组件提供。 */
export type TableSettings = StyleConfigInputProps<Pick<TableProps, '$styleConfig' | 'virtual'>>

export interface TableController extends KitController<{ props: TableProps }> {}

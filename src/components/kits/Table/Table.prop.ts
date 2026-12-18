/** Table 只接收二维坐标、渲染函数及显示和交互配置。 */
import { type KitProps, type KitController } from '../../tools/kit'
import type { JSXable } from '../../tools/toJSX'
import type { TableStyleConfig } from './Table.style'

export const componentName = 'Table'
export type TableColumnKey = string | number
export type TableCellSelection = { rowIndex: number; columnKey: TableColumnKey }

export type TableProps = KitProps<{
  $styleConfig: TableStyleConfig
  controller: TableController
  props: {
    /** 必填。数据行数。 */
    rowCount: number
    /** 必填。列数。 */
    columnCount: number
    /** 默认按位置识别。可重排的行列由上层提供稳定身份。 */
    rowKey?: (index: number) => string
    /** 没有显式行键时，按身份值和出现次序复用行。 */
    rowIdentity?: (index: number) => unknown
    columnKey?: (index: number) => TableColumnKey
    renderHeader?: (column: number) => JSXable
    /** 必填。按行列坐标生成单元格内容。 */
    renderCell: (row: number, column: number) => JSXable
    cellTitle?: (row: number, column: number) => string | undefined
    cellIntensity?: (row: number, column: number) => number | null | undefined
    cellAriaLabel?: (row: number, column: number) => string | undefined
    selectableColumns?: TableColumnKey[]
    cellSelection?: TableCellSelection
    onCellSelect?: (cell: TableCellSelection & { rowKey: string }) => void
    virtual?: { key: string }
  }
}>

/** 组合组件可转交的表格配置，行列内容和坐标由组合组件提供。 */
export type TableSettings = Partial<Pick<TableProps, '$styleConfig' | 'virtual' | keyof TableStyleConfig>>

export interface TableController extends KitController<{ props: TableProps }> {}

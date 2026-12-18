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
    /**
     * 默认按位置识别。可重排的行列由上层提供稳定身份。
     * @param index - 行下标
     * @returns 重排后仍稳定的行键
     */
    rowKey?: (index: number) => string
    /**
     * 没有显式行键时，按身份值和出现次序复用行。
     * @param index - 行下标
     * @returns 用来复用行的身份值
     */
    rowIdentity?: (index: number) => unknown
    /**
     * 识别同一列。
     * @param index - 列下标
     * @returns 重排后仍稳定的列键
     */
    columnKey?: (index: number) => TableColumnKey
    /**
     * 生成表头。
     * @param column - 列下标
     * @returns 当前列的表头内容
     */
    renderHeader?: (column: number) => JSXable
    /**
     * 按行列位置生成单元格。
     * @param row - 行下标
     * @param column - 列下标
     * @returns 单元格内容
     */
    renderCell: (row: number, column: number) => JSXable
    /**
     * 提供单元格提示。
     * @param row - 行下标
     * @param column - 列下标
     * @returns 提示文字，省略时不显示
     */
    cellTitle?: (row: number, column: number) => string | undefined
    /**
     * 设置单元格的着色强度。
     * @param row - 行下标
     * @param column - 列下标
     * @returns 当前单元格的强度
     */
    cellIntensity?: (row: number, column: number) => number | null | undefined
    /**
     * 为单元格提供无障碍名称。
     * @param row - 行下标
     * @param column - 列下标
     * @returns 读屏时使用的名称
     */
    cellAriaLabel?: (row: number, column: number) => string | undefined
    selectableColumns?: TableColumnKey[]
    cellSelection?: TableCellSelection
    /**
     * 接收选中的单元格。
     * @param cell - 选中位置和行列信息
     */
    onCellSelect?: (cell: TableCellSelection & { rowKey: string }) => void
    virtual?: { key: string }
  }
}>

/** 组合组件可转交的表格配置，行列内容和坐标由组合组件提供。 */
export type TableSettings = Partial<Pick<TableProps, '$styleConfig' | 'virtual' | keyof TableStyleConfig>>

export interface TableController extends KitController<{ props: TableProps }> {}

/** Database 组织原始记录、展示列与视图，保留字段和合成列的类型关系。 */
import {
  type KitProps,
  type KitController,
} from '../../tools/kit'
import type { Source } from '@/foundation'
import type { JSXable } from '../../tools/toJSX'
import type { TableColumnKey, TableSettings } from '../Table/Table.prop'
import type { ContentTag } from '../Content/Content.prop'

/** 同一组记录支持的视图。 */
export type DatabaseView = 'json' | 'table'

/** 列定义描述表头和记录内容。 */
export interface DatabaseColumn<Row> {
  title: Source<JSXable>
  render: (row: Row, index: number) => JSXable
}

export const componentName = 'Database'

/** 可用作 State 普通属性的业务列键，例如 name、amount 或数字索引。 */
export type DatabaseColumnKey = TableColumnKey

/** 字段列交付对应字段值，合成列交付 undefined。 */
export type DatabaseCellValue<Row, Key> =
  Row[Key & keyof Row] | (Key extends keyof Row ? never : undefined)

/** 单元格的受控行列身份。 */
export type DatabaseCellSelection<ColumnKey> = { rowIndex: number; columnKey: ColumnKey }

/**
 * 表格数据、列选择与单元格表达；根节点声明沿用 Kit。
 * 公共 children 保留统一输入位置，按列定义或字段生成表格内容。
 */
export type DatabaseProps<
  Row = object,
  ColumnKey extends DatabaseColumnKey = keyof Row & DatabaseColumnKey,
> = KitProps<{
  props: DatabaseProps<Row, ColumnKey>
  domTag: ContentTag
  controller: DatabaseController<Row, ColumnKey>
}> & {
  title?: Source<JSXable>
  description?: Source<JSXable>
  views?: Source<DatabaseView[] | undefined>
  defaultView?: Source<DatabaseView | undefined>
  /** 表格视图配置由 Table 定义并解释。 */
  tableSettings?: Source<TableSettings | undefined>

  /** 自定义展示列优先于从记录字段生成的列。 */
  columns?: Source<DatabaseColumn<Row>[] | undefined>
  /** 同构对象队列；第一行对象的 key 决定默认列顺序，可由补充声明提供，视图读取记录时必须有值。 */
  data?: Source<Row[]>

  /** 显示列及顺序，允许合成列；未提供时使用第一行对象的全部字段。空数据仍保留显式列。 */
  keys?: Source<DatabaseColumnKey[] | undefined>

  /** 各列的原生单元格提示，读取原始行和零基行号。 */
  cellTitle?: Source<Partial<
    Record<DatabaseColumnKey, (row: Row, index: number) => string | undefined>
  > | undefined>
  /** 各列的 0～1 着色强度；null 使用最低强度，不承担业务比例计算。 */
  cellIntensity?: Source<Partial<
    Record<DatabaseColumnKey, (row: Row, index: number) => number | null>
  > | undefined>

  /** 可选择的列；未提供时保持普通单元格。 */
  selectableColumns?: Source<ColumnKey[] | undefined>
  /** 调用方持有的当前选择。 */
  cellSelection?: Source<DatabaseCellSelection<ColumnKey> | undefined>
  /** 用户选择单元格时返回原始行及其身份。 */
  onCellSelect?: Source<((cell: DatabaseCellSelection<ColumnKey> & { row: Row }) => void) | undefined>
  /** 可选单元格的无障碍名称。 */
  cellAriaLabel?: Source<Partial<Record<DatabaseColumnKey, (row: Row, index: number) => string | undefined>> | undefined>

  /** 记录本身的稳定身份，与使用哪种视图无关。 */
  rowKey?: Source<((row: Row) => string) | undefined>

  /** 为字段列和合成列提供显示内容。 */
  renderParts?: Source<{
    /** 将当前单元格值和它所属的对象 key 渲染为单元格内容。 */
    tableCell?: {
      [Key in ColumnKey]?: (
        value: DatabaseCellValue<Row, Key>,
        columnKey: Key,
        row: Row,
        index: number,
      ) => JSXable
    }

    /** 将当前对象 key 渲染为表头内容。 */
    tableHead?: {
      [Key in ColumnKey]?: (columnKey: Key) => JSXable
    }
  } | undefined>
}

/** 指定行、列关系的实例输入控制。 */
export interface DatabaseController<
  Row = object,
  ColumnKey extends DatabaseColumnKey = keyof Row & DatabaseColumnKey,
> extends KitController<{ props: DatabaseProps<Row, ColumnKey> }> {}

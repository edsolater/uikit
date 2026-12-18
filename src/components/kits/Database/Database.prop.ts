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
  /**
   * 生成单元格内容。
   * @param row - 当前行的数据
   * @param index - 行下标
   * @returns 单元格中显示的内容
   */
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
  domTag: ContentTag
  controller: DatabaseController<Row, ColumnKey>
  props: {
    title?: JSXable
    description?: JSXable
    views?: DatabaseView[]
    defaultView?: DatabaseView
    /** 表格视图配置由 Table 定义并解释。 */
    tableSettings?: TableSettings
    /** 自定义展示列优先于从记录字段生成的列。 */
    columns?: DatabaseColumn<Row>[]
    /** 必填。字段相同的记录列表。默认按首条记录的字段顺序排列。可通过补充声明传入，读取时必须有值。 */
    data: Row[]
    /** 显示列及顺序，允许合成列；未提供时使用第一行对象的全部字段。空数据仍保留显式列。 */
    keys?: DatabaseColumnKey[]
    /** 各列的原生单元格提示，读取原始行和零基行号。 */
    cellTitle?: Partial<
      Record<DatabaseColumnKey, (row: Row, index: number) => string | undefined>
    >
    /** 各列的 0～1 着色强度；null 使用最低强度，不承担业务比例计算。 */
    cellIntensity?: Partial<
      Record<DatabaseColumnKey, (row: Row, index: number) => number | null>
    >
    /** 可选择的列；未提供时保持普通单元格。 */
    selectableColumns?: ColumnKey[]
    /** 调用方持有的当前选择。 */
    cellSelection?: DatabaseCellSelection<ColumnKey>
    /**
     * 接收选中的单元格。
     * @param cell - 单元格位置与原始行数据
     */
    onCellSelect?: (cell: DatabaseCellSelection<ColumnKey> & { row: Row }) => void
    /** 可选单元格的无障碍名称。 */
    cellAriaLabel?: Partial<Record<DatabaseColumnKey, (row: Row, index: number) => string | undefined>>
    /**
     * 识别同一条记录。
     * @param row - 原始记录
     * @returns 切换视图后仍稳定的行键
     */
    rowKey?: (row: Row) => string
    /** 为字段列和合成列提供显示内容。 */
    renderParts?: {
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
    }
  }
}>

/** 指定行、列关系的实例输入控制。 */
export interface DatabaseController<
  Row = object,
  ColumnKey extends DatabaseColumnKey = keyof Row & DatabaseColumnKey,
> extends KitController<{ props: DatabaseProps<Row, ColumnKey> }> {}

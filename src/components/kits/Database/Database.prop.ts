/** Database 组织原始记录、展示列与视图，保留字段和合成列的类型关系。 */
import {
  kitPropDefinition,
  type KitProps,
  type KitPropDefinition,
  type KitController,
  type KitInputProps,
} from '../../tools/kit'
import type { Source, JSX } from '@/foundation'
import type { JSXable } from '../../tools/toJSX'
import type { ControllerRegistry } from '../../tools/kit'
import type { ControllerProps } from '../../tools/propDefinition'
import type { TableSettings } from '../Table/Table.prop'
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
export type DatabaseColumnKey = string | number

/** 字段列交付对应字段值，合成列交付 undefined。 */
export type DatabaseCellValue<Row, ColumnKey> =
  Row[ColumnKey & keyof Row] | (ColumnKey extends keyof Row ? never : undefined)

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
}> & {
  title?: Source<JSXable>
  description?: Source<JSXable>
  views?: Source<readonly DatabaseView[] | undefined>
  defaultView?: DatabaseView
  /** 自定义展示列优先于从记录字段生成的列。 */
  columns?: Source<DatabaseColumn<Row>[] | undefined>
  /** 同构对象队列；第一行对象的 key 决定默认列顺序，允许接收动态派生值。 */
  data: Source<Row[]>

  /** 显示列及顺序，允许合成列；未提供时使用第一行对象的全部字段。空数据仍保留显式列。 */
  keys?: Source<ColumnKey[] | undefined>

  /** 各列的原生单元格提示，读取原始行和零基行号。 */
  cellTitle?: Partial<
    Record<ColumnKey, (row: Row, index: number) => string | undefined>
  >
  /** 各列的 0～1 着色强度；null 使用最低强度，不承担业务比例计算。 */
  cellIntensity?: Partial<
    Record<ColumnKey, (row: Row, index: number) => number | null>
  >

  /** 可选择的列；未提供时保持普通单元格。 */
  selectableColumns?: Source<ColumnKey[] | undefined>
  /** 调用方持有的当前选择。 */
  cellSelection?: Source<DatabaseCellSelection<ColumnKey> | undefined>
  /** 用户选择单元格时返回原始行及其身份。 */
  onCellSelect?: (cell: DatabaseCellSelection<ColumnKey> & { row: Row }) => void
  /** 可选单元格的无障碍名称。 */
  cellAriaLabel?: Partial<Record<ColumnKey, (row: Row, index: number) => string | undefined>>

  /** 记录本身的稳定身份，与使用哪种视图无关。 */
  rowKey?: (row: Row) => string
  /** 表格视图配置由 Table 定义并解释。 */
  tableSettings?: TableSettings<ColumnKey | number>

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

/** 组件自有输入的读取方式。 */
const ownPropDefinition = {
  title: 'source',
  description: 'source',
  views: 'source',
  defaultView: 'untracked-value',
  columns: 'source',
  data: 'source',
  keys: 'source',
  renderParts: 'tracked-value',
  cellTitle: 'tracked-value',
  cellIntensity: 'tracked-value',
  selectableColumns: 'source',
  cellSelection: 'source',
  onCellSelect: 'only-through-prop',
  cellAriaLabel: 'tracked-value',
  rowKey: 'only-through-prop',
  tableSettings: 'tracked-value',
} as const

/** 完整字段协议，公共输入由 Kit 提供。 */
export type DatabasePropDefinition = KitPropDefinition<
  typeof ownPropDefinition
>

/** 运行时协议与输入类型共同约束读取方式。 */
export const propDefinition: DatabasePropDefinition = {
  ...kitPropDefinition,
  ...ownPropDefinition,
}

/** 指定行、列关系的实例输入控制。 */
export interface DatabaseController<
  Row = object,
  ColumnKey extends DatabaseColumnKey = keyof Row & DatabaseColumnKey,
> extends KitController<{
  props: DatabaseProps<Row, ColumnKey>
  propDefinition: DatabasePropDefinition
}> {}

/** 行列相关字段由精确 ref 控制；集合只提供与具体记录类型无关的字段。 */
export interface DatabaseComponent {
  <Row, ColumnKey extends DatabaseColumnKey = keyof Row & DatabaseColumnKey>(
    props: KitInputProps<DatabaseProps<Row, ColumnKey>>,
  ): JSX.Element
  controllers: ControllerRegistry<{
    controller: {
      props: ControllerProps<Omit<
        DatabaseProps<Record<DatabaseColumnKey, unknown>, DatabaseColumnKey>,
        'columns' | 'data' | 'keys' | 'renderParts' | 'cellTitle' | 'cellIntensity' | 'selectableColumns' | 'cellSelection' | 'onCellSelect' | 'cellAriaLabel' | 'rowKey' | 'ref'
      >>
    }
  }>
}

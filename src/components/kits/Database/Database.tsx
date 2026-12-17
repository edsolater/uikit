/** Database 管理同一组记录的视图，只有表格使用列定义。 */
import { IdGenerator, isBoolean } from '@edsolater/fnkit'
import { createState, Show, state, val, type State } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import { Content } from '../Content/Content'
import { Description } from '../Description/Description'
import { Heading } from '../Heading/Heading'
import type { JSXable } from '../../tools/toJSX'
import { Json } from '../Json/Json'
import { Table, settingsToProps } from '../Table/Table'
import { Tabs } from '../Tabs/Tabs'
import {
  componentName,
  propDefinition,
  type DatabaseComponent,
  type DatabaseColumnKey,
  type DatabaseController,
  type DatabaseProps,
  type DatabaseView,
} from './Database.prop'
import './Database.style'

const descriptionIds = new IdGenerator('uikit-database-description')
const labels = { json: 'JSON', table: '表格' }

type RecordRow = Record<DatabaseColumnKey, unknown>

type ViewInput = Pick<DatabaseProps<RecordRow, DatabaseColumnKey>,
  'columns' | 'keys' | 'rowKey' | 'renderParts' | 'cellTitle' | 'cellIntensity' | 'cellAriaLabel' |
  'selectableColumns' | 'cellSelection' | 'onCellSelect' | 'tableSettings'
> & {
  data: State<RecordRow[]>
}

/** 一组记录只关联一份说明，切换视图时保持同一个无障碍标识。 */
function createDescription(description: DatabaseProps['description']) {
  const id = `uikit-database-description-${descriptionIds.genID()}`
  const visible = state(() => {
    const content = val(description)
    return content != null && !isBoolean(content) && content !== ''
  })
  const headingContent = state(() => val(visible) ? <Piv id={id}>{description}</Piv> : undefined)
  return { id, visible, headingContent }
}

/** 当前选择不可用时展示首个视图。未配置视图的实例默认只展示表格。 */
function createViews(views: DatabaseProps['views'], defaultView: DatabaseView | undefined) {
  const available = state<readonly DatabaseView[]>(() => val(views) ?? ['table'])
  const selected = createState(defaultView)
  const current = state(() => val(available).find(view => view === val(selected)) ?? val(available)[0])
  const items = state(() => val(available).map(value => ({ value, label: labels[value] })))
  return { current, items, select: (view: DatabaseView) => selected.set(view) }
}

/** 同构记录未指定列时，按第一条记录的可枚举字段顺序自动收集。 */
function collectFields(records: RecordRow[]) {
  return Object.keys(records[0] ?? {})
}

/** 自定义列以位置标识，显式字段按首次出现的顺序展示。 */
function resolveColumnKeys(props: Pick<ViewInput, 'columns' | 'keys' | 'data'>) {
  const columns = val(props.columns)
  if (columns) return columns.map((_, index) => index)
  const keys = val(props.keys)
  return keys ? [...new Set(keys)] : collectFields(val(props.data))
}

type ColumnContent = Pick<ViewInput, 'columns' | 'renderParts'>

function renderColumnTitle<Key extends DatabaseColumnKey>(props: ColumnContent, column: number, key: Key) {
  return val(props.columns)?.[column]?.title ?? props.renderParts?.tableHead?.[key]?.(key) ?? key
}

/** 自定义列直接读取记录，字段列还可按键格式化其原值。 */
function renderRecordCell<Key extends DatabaseColumnKey>(
  props: ColumnContent, row: RecordRow, index: number, column: number, key: Key,
) {
  const definition = val(props.columns)?.[column]
  if (definition) return definition.render(row, index)
  const value = row[key]
  return props.renderParts?.tableCell?.[key]?.(value, key, row, index) ?? (value as JSXable)
}

/** 只在进入表格视图后建立坐标与记录的映射。 */
function renderTableView(props: ViewInput) {
  const { rowKey, onCellSelect } = props
  const settings = state(() => settingsToProps(props.tableSettings))
  const keys = state(() => resolveColumnKeys(props))
  const columnKey = (column: number) => val(keys[column])
  const rowAt = (index: number) => val(props.data[index])
  return (
    <Show when={val(props.columns)?.length !== 0}>
      <Table
        shadowProps={val(settings)}
        rowCount={props.data.length}
        columnCount={keys.length}
        rowKey={rowKey && (index => rowKey(rowAt(index)))}
        rowIdentity={rowAt}
        columnKey={columnKey}
        renderHeader={column => renderColumnTitle(props, column, columnKey(column))}
        renderCell={(index, column) => renderRecordCell(props, rowAt(index), index, column, columnKey(column))}
        cellTitle={(row, column) => props.cellTitle?.[columnKey(column)]?.(rowAt(row), row)}
        cellIntensity={(row, column) => props.cellIntensity?.[columnKey(column)]?.(rowAt(row), row)}
        cellAriaLabel={(row, column) => props.cellAriaLabel?.[columnKey(column)]?.(rowAt(row), row)}
        selectableColumns={props.selectableColumns}
        cellSelection={props.cellSelection}
        onCellSelect={
          onCellSelect &&
          (({ rowIndex, columnKey }) => onCellSelect({ row: rowAt(rowIndex), rowIndex, columnKey }))
        }
      />
    </Show>
  )
}

function renderView(view: DatabaseView, props: ViewInput) {
  switch (view) {
    case 'json': return <Json data={props.data} />
    case 'table': return renderTableView(props)
  }
}

const component = kit<
  DatabaseProps<RecordRow, DatabaseColumnKey>,
  DatabaseController<RecordRow, DatabaseColumnKey>,
  typeof propDefinition
>(
  {
    name: componentName,
    componentDescription: '以表格或 JSON 查看同一组记录',
    propDefinition,
  },
  (props, { name }) => {
    const description = createDescription(props.description)
    const views = createViews(props.views, props.defaultView)
    const renderSelectedView = (view: DatabaseView) => renderView(view, props)

    return (
      <Content
        shadowProps={props}
        class={name}
        htmlProps={{ 'role': 'group', 'aria-describedby': val(description.visible) ? description.id : false }}
      >
        <Show
          when={props.title}
          fallback={
            <Show when={description.visible}>
              <Description id={description.id}>{props.description}</Description>
            </Show>
          }
        >
          <Heading description={description.headingContent}>{props.title}</Heading>
        </Show>
        <Show
          when={val(views.items).length > 1}
          fallback={
            <Show when={views.current} keyed>
              {renderSelectedView}
            </Show>
          }
        >
          <Tabs label="数据视图" items={views.items} value={views.current} onChange={views.select}>
            {renderSelectedView}
          </Tabs>
        </Show>
      </Content>
    )
  },
)

export const Database: DatabaseComponent = component as unknown as DatabaseComponent

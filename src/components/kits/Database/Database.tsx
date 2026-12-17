/** Database 管理同一组记录的视图，只有表格使用列定义。 */
import { IdGenerator, isBoolean } from '@edsolater/fnkit'
import { createState, Show, state, untrack, val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponentContext } from '../../tools/kit'
import { Content } from '../Content/Content'
import { Description } from '../Description/Description'
import { Heading } from '../Heading/Heading'
import type { JSXable } from '../../tools/toJSX'
import { Json } from '../Json/Json'
import { Table, settingsToProps } from '../Table/Table'
import { Tabs } from '../Tabs/Tabs'
import {
  componentName,
  type DatabaseColumnKey,
  type DatabaseCellValue,
  type DatabaseProps,
  type DatabaseView,
} from './Database.prop'
import './Database.style'

const descriptionIds = new IdGenerator('uikit-database-description')
const labels = { json: 'JSON', table: '表格' }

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
  const available = state<DatabaseView[]>(() => val(views) ?? ['table'])
  const selected = createState(defaultView)
  const current = state(() => val(available).find(view => view === val(selected)) ?? val(available)[0])
  const items = state(() => val(available).map(value => ({ value, label: labels[value] })))
  return { current, items, select: (view: DatabaseView) => selected.set(view) }
}

/** 记录可由补充声明交付。按需检查记录或长度，保留列表长度的独立订阅。 */
function requireData<Value>(value: Value | undefined): Value {
  if (value === undefined) throw new TypeError('Database 缺少 data')
  return value
}

/** 同构记录未指定列时，按第一条记录的可枚举字段顺序自动收集。 */
function collectFields(records: unknown[]) {
  return Object.keys(records[0] ?? {})
}

/** 自定义列以位置标识，显式字段按首次出现的顺序展示。 */
function resolveColumnKeys<Row, K extends DatabaseColumnKey>(props: Pick<DatabaseProps<Row, K>, 'columns' | 'keys' | 'data'>) {
  const columns = val(props.columns)
  if (columns) return columns.map((_, index) => index)
  const keys = val(props.keys)
  return keys ? [...new Set(keys)] : collectFields(requireData(val(props.data)))
}

type ColumnContent<Row, K extends DatabaseColumnKey> = Pick<DatabaseProps<Row, K>, 'columns' | 'renderParts'>

function renderColumnTitle<Row, K extends DatabaseColumnKey, Key extends DatabaseColumnKey>(props: ColumnContent<Row, K>, column: number, key: Key) {
  return val(props.columns)?.[column]?.title ?? val(props.renderParts)?.tableHead?.[key]?.(key) ?? key
}

/** 自定义列直接读取记录，字段列还可按键格式化其原值。 */
function renderRecordCell<Row, K extends DatabaseColumnKey, Key extends DatabaseColumnKey>(
  props: ColumnContent<Row, K>, row: Row, index: number, column: number, key: Key,
) {
  const definition = val(props.columns)?.[column]
  if (definition) return definition.render(row, index)
  // 运行时读取同一个键；将编译器无法从宽键证明的关联限制在这一处。
  const value = (row as Row & Record<Key, DatabaseCellValue<Row, Key>>)[key]
  return val(props.renderParts)?.tableCell?.[key]?.(value, key, row, index) ?? (value as JSXable)
}

/** 只在进入表格视图后建立坐标与记录的映射。 */
function renderTableView<Row, K extends DatabaseColumnKey>(props: DatabaseProps<Row, K>) {
  const { rowKey, onCellSelect } = props
  const settings = state(() => settingsToProps(val(props.tableSettings)))
  const keys = state(() => resolveColumnKeys(props))
  const columnKey = (column: number) => val(keys[column])
  // 保留长度与单行各自的订阅，更新一行时不触发整张表重新布局。
  const data = state(props.data)
  // 表格订阅稳定的行数来源，不能在 JSX 中先取快照打断行身份更新。
  const rowCount = state(() => requireData(val(data.length)))
  // 记录数组的每一项是行本身，State 的属性代理在这里解包单行。
  const rowAt = (index: number) => val(data[index]) as Row
  return (
    <Show when={val(props.columns)?.length !== 0}>
      <Table
        shadowProps={val(settings)}
        rowCount={rowCount}
        columnCount={keys.length}
        rowKey={val(rowKey) && (index => val(rowKey)!(rowAt(index)))}
        rowIdentity={rowAt}
        columnKey={columnKey}
        renderHeader={column => renderColumnTitle(props, column, columnKey(column))}
        renderCell={(index, column) => renderRecordCell(props, rowAt(index), index, column, columnKey(column))}
        cellTitle={(row, column) => val(props.cellTitle)?.[columnKey(column)]?.(rowAt(row), row)}
        cellIntensity={(row, column) => val(props.cellIntensity)?.[columnKey(column)]?.(rowAt(row), row)}
        cellAriaLabel={(row, column) => val(props.cellAriaLabel)?.[columnKey(column)]?.(rowAt(row), row)}
        selectableColumns={props.selectableColumns}
        cellSelection={props.cellSelection}
        onCellSelect={
          // Table 仅对 selectableColumns 内的键发出选择事件。
          val(onCellSelect) &&
          (({ rowIndex, columnKey }) => val(onCellSelect)!({ row: rowAt(rowIndex), rowIndex, columnKey: columnKey as K }))
        }
      />
    </Show>
  )
}

function renderView<Row, K extends DatabaseColumnKey>(view: DatabaseView, props: DatabaseProps<Row, K>) {
  switch (view) {
    case 'json': return <Json data={requireData(val(props.data))} />
    case 'table': return renderTableView(props)
  }
}

export const Database = kit(
  {
    name: componentName,
    componentDescription: '以表格或 JSON 查看同一组记录',
    readonlyProps: ['rowKey', 'onCellSelect'] satisfies (keyof DatabaseProps)[],
  },
  <Row = object, K extends DatabaseColumnKey = keyof Row & DatabaseColumnKey>(props: DatabaseProps<Row, K>, { name }: KitComponentContext) => {
    const description = createDescription(props.description)
    const views = createViews(props.views, untrack(() => val(props.defaultView)))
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

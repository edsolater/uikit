/**
 * 已挂载的表头格、正文行与正文格。
 *
 * 按绝对行列坐标取内容，附上无障碍属性，并处理格子的鼠标和键盘选择。
 *
 * 挂载集合按业务身份保留节点，内容与选择需要跟随这些身份的当前位置。
 */
import { For, omitProps, state, untrack, val, type Source } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import type { HTMLPropsRecord } from '../../Piv/html-props'
import type { EventCallback } from '../../Piv/on/event-listeners'
import { clickFromKeyboard } from '../../plugins/kits/clickable/clickable'
import { createInactivePlugin } from '../../plugins/tools/createInactivePlugin'
import { kit, type KitProps, type KitController } from '../../tools/kit'
import { StableCell } from '../StableCell/StableCell'
import { stableCellPropDefinition, type StableCellProps } from '../StableCell/StableCell.prop'
import type { TableColumnKey, TableProps } from './Table.prop'
import {
  cellStyleConfig,
  headerStyleConfig,
  type TableCellStyleConfig,
  type TableHeaderStyleConfig,
} from './Table.style'
import type { ColumnLayout } from './column-layout'
import type { Coordinates } from './coordinates'
import type { Measurements, createSizeScope } from './geometry'
import type { MountedTableRow } from './mounts'
import type { Viewport } from './viewport'
import type { Publication, WindowWork } from './work-scheduler'

/** 表格单元格只向尺寸容器提交记忆身份及就绪状态。 */
type TableCellSizeProps = Pick<StableCellProps, 'identity' | 'memory' | 'scope' | 'ready'>

/** 内部正文格的尺寸、样式与选择输入。 */
type TableCellProps = TableCellSizeProps & KitProps<{ $styleConfig: TableCellStyleConfig; controller: TableCellController }> & {
  /** 当前格是否接受选择。 */
  selectable?: Source<boolean | undefined>
  /** 选择当前格，记录及索引由 Table 解释。 */
  onSelect: () => void
}

/** 表头独立解释样式，尺寸行为交给 StableCell。 */
type TableHeaderProps = TableCellSizeProps & KitProps<{ $styleConfig: TableHeaderStyleConfig; controller: TableHeaderController }>

/** 正文格仅增加选择输入，尺寸字段仍沿用 StableCell 的输入协议。 */
const cellPropDefinition = { ...stableCellPropDefinition, selectable: 'source', onSelect: 'only-through-prop' } as const
/** 内部表头控制字段由统一 Kit 协议生成。 */
type TableHeaderController = KitController<{ props: TableHeaderProps; propDefinition: typeof stableCellPropDefinition }>
/** 内部正文格控制字段由统一 Kit 协议生成。 */
type TableCellController = KitController<{ props: TableCellProps; propDefinition: typeof cellPropDefinition }>

/**
 * 正文格只需要鼠标与键盘激活，不创建 hover／focus／pressed 状态或等待 DOM 的任务。
 * 声明保留 Plugin 层的优先级；选择资格变化只启停监听和 tabIndex，不改变输入结构。
 */
const selectableCell = createInactivePlugin<{
  selectable: Source<boolean | undefined>
  onSelect(): void
}, {}>({
  name: 'table-cell-selection',
  pluginCore({ pluginOptions: options, addProps }) {
    const onKeyUp: EventCallback<'keyup'> = sample => {
      if (val(options.selectable)) clickFromKeyboard(sample)
    }
    const activation = {
      click: () => { if (val(options.selectable)) options.onSelect() },
      keyup: onKeyUp,
    }
    addProps({
      htmlProps: { get tabIndex() { return val(options.selectable) ? 0 : undefined } },
      get on() { return val(options.selectable) ? activation : [] },
    })
    return {}
  },
})

/** 表头格拥有列头语义与自身 Token 覆盖。 */
const Header = kit<TableHeaderProps, TableHeaderController, typeof stableCellPropDefinition>(
  {
    name: 'TableHeader',
    componentDescription: '表格列头',
    propDefinition: stableCellPropDefinition,
    $styleConfig: headerStyleConfig,
  },
  (props, { name }) => (
    <StableCell shadowProps={omitProps(props, '$styleConfig')} class={name} htmlProps={{ role: 'columnheader' }}>
      {props.children}
    </StableCell>
  ),
)

/** 正文格拥有选择交互、单元格语义及自身 Token 覆盖。 */
const Cell = kit<TableCellProps, TableCellController, typeof cellPropDefinition>(
  {
    name: 'TableCell',
    componentDescription: '表格单元格',
    propDefinition: cellPropDefinition,
    $styleConfig: cellStyleConfig,
  },
  (props, { name }) => {
    const selection = selectableCell({ selectable: props.selectable, onSelect: props.onSelect })
    return (
      <StableCell
        shadowProps={omitProps(props, '$styleConfig')}
        class={name}
        use={selection}
        htmlProps={{ role: 'cell' }}
      >
        {props.children}
      </StableCell>
    )
  },
)

/** 点击可能发生在坐标发布之前，按最新行列确认目标是否仍存在。 */
function selectCell(props: Pick<TableProps, 'selectableColumns' | 'onCellSelect'>, coords: CellContext['coords'], rowKey: string, key: TableColumnKey) {
  const { currentColumns, currentRows, rowKeys, rowIndexByKey } = coords
  if (!val(props.selectableColumns)?.includes(key) || !val(currentColumns).includes(key)) return
  const rows = val(currentRows)
  const rowIndex = rows === val(rowKeys) ? val(rowIndexByKey).get(rowKey) : rows.indexOf(rowKey)
  if (rowIndex !== undefined && rowIndex >= 0) {
    props.onCellSelect?.({ rowKey, rowIndex, columnKey: key })
  }
}

/** 表头格与正文格共用的取值、尺寸和选择来源。 */
type CellContext = {
  props: Pick<TableProps,
    'rowCount' | 'columnCount' | 'renderHeader' | 'renderCell' | 'cellTitle' | 'cellAriaLabel' |
    'cellIntensity' | 'cellSelection' | 'selectableColumns' | 'onCellSelect'
  >
  coords: Pick<Coordinates, 'rowKeys' | 'currentRows' | 'currentColumns' | 'rowIndexByKey' | 'columnIndexByKey'>
  layout: Pick<ColumnLayout, 'columnLayout' | '$columnMinWidths' | '$styleConfig'>
  memory: Measurements['memory']
  scope: ReturnType<typeof createSizeScope>
  selectableColumns: Source<Set<TableColumnKey>>
}

/** 表头与正文使用同一个列宽来源和尺寸控制器。 */
export function renderHeader(context: CellContext, key: TableColumnKey, windowWork: WindowWork) {
  const { props, memory, scope, coords: { columnIndexByKey }, layout: { columnLayout, $columnMinWidths, $styleConfig } } = context
  const headerView = windowWork.publication(() => 1)
  const render = headerView(() => props.renderHeader?.(val(columnIndexByKey).get(key)!))
  const content = headerView(() => val(render()))
  return (
    <Header
      memory={memory}
      scope={scope}
      identity={{ widthKey: JSON.stringify([typeof key, key]), source: JSON.stringify(['header']) }}
      class="Table-header-cell"
      $width={val(columnLayout).get(key)?.width}
      $minWidth={$columnMinWidths?.[key]}
      $styleConfig={$styleConfig?.$headerStyleConfig}
      htmlProps={{ 'aria-colindex': val(columnIndexByKey).get(key)! + 1 }}
    >
      {content()}
    </Header>
  )
}

/** 只向渲染器交付仍在表内的绝对坐标。 */
function renderCell(
  context: CellContext, entry: MountedTableRow, key: TableColumnKey,
  selectedColumn: Source<TableColumnKey | undefined>, rowView: Publication,
) {
  const { props, memory, scope, selectableColumns, coords, layout } = context
  const { columnIndexByKey } = coords
  const { columnLayout, $columnMinWidths, $styleConfig } = layout
  /** 这份尺寸身份随格子创建和销毁，字段值或选中状态变化都不重建它。 */
  const identity = { widthKey: JSON.stringify([typeof key, key]), source: JSON.stringify(['row', entry.key]), heightKey: entry.key }
  // 退场格可能晚于行列更新才释放，不能向调用方索取已退出的坐标。
  const column = state(() => {
    const index = val(columnIndexByKey).get(key)
    if (index !== undefined && index < val(props.columnCount)) return index
  })
  const readCell = <T,>(read?: (row: number, column: number) => T) => {
    if (!read) return
    const r = val(entry.index)
    const c = val(column)
    if (r < val(props.rowCount) && c !== undefined) return read(r, c)
  }
  // 分开订阅渲染结果及其内容，Promise 兑现时无需再次执行渲染器。
  const render = rowView(() => readCell(props.renderCell))
  const content = rowView(() => val(render()))
  const title = rowView(() => readCell(props.cellTitle))
  const label = rowView(() => val(selectableColumns).has(key) ? readCell(props.cellAriaLabel) : undefined)
  const intensity = rowView(() => readCell(props.cellIntensity))
  /** Piv 分字段订阅。更新文字标签时，列号、标题和选择属性继续保有各自的依赖。 */
  const attributes = {
    get 'aria-colindex'() { return val(columnIndexByKey).get(key)! + 1 },
    get 'attr:title'() { return title() },
    get 'data-intensity'() { return intensity() !== undefined },
    get 'attr:aria-label'() { return label() },
    get 'attr:aria-current'() {
      return val(selectableColumns).has(key) ? String(val(selectedColumn) === key) : undefined
    },
  }
  return (
    <Cell
      memory={memory}
      scope={scope}
      identity={identity}
      class="Table-cell"
      selectable={val(selectableColumns).has(key)}
      onSelect={() => selectCell(props, coords, entry.key, key)}
      $width={val(columnLayout).get(key)?.width}
      $minWidth={$columnMinWidths?.[key]}
      $intensity={intensity()}
      $styleConfig={$styleConfig?.$cellStyleConfig}
      htmlProps={attributes}
    >
      {content()}
    </Cell>
  )
}

/** 每行只订阅自己的选择状态，可见行优先发布。 */
export function renderRow(context: CellContext, entry: MountedTableRow, windowWork: WindowWork, viewport: Viewport) {
  const { props, coords: { rowIndexByKey } } = context
  const rowView = windowWork.publication(() => {
    const { published, top, height } = viewport
    const index = val(entry.index)
    return published && index >= published.geometry.rows.findIndexAt(top) &&
      index <= published.geometry.rows.findIndexAt(top + height) ? 1 : 2
  }, () => val(rowIndexByKey).has(entry.key))
  const selectedColumn = state(rowView(() => {
    const selection = val(props.cellSelection)
    return selection?.rowIndex === val(entry.index) ? selection.columnKey : undefined
  }))
  /** 同键行的身份与角色固定，只有绝对行号在重排时更新。 */
  const attributes = {
    role: 'row',
    'data-row-key': entry.key,
    get 'aria-rowindex'() { return val(entry.index) + (props.renderHeader ? 2 : 1) },
  } satisfies HTMLPropsRecord
  return (
    <Piv
      class="Table-row"
      htmlProps={attributes}
    >
      <For each={entry.columns.readOrderedKeys()} keyed={key => key}>
        {key => renderCell(context, entry, untrack(key), selectedColumn, rowView)}
      </For>
    </Piv>
  )
}

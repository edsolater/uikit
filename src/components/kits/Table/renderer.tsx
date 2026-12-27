/**
 * 已挂载的表头格、正文行与正文格。
 *
 * 按绝对行列坐标取内容，附上无障碍属性，并处理格子的鼠标和键盘选择。
 *
 * 挂载集合按业务身份保留节点，内容与选择需要跟随这些身份的当前位置。
 */
import { For, omitProps, state, untrack, val, type Source } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { Piv } from '../../Piv/Piv'
import type { HTMLPropsRecord } from '../../Piv/html-props'
import type { EventCallback } from '../../Piv/on/event-listeners'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { clickFromKeyboard } from '../../plugins/kits/clickable/clickable'
import { createInactivePlugin } from '../../plugins/tools/createInactivePlugin'
import { kit, type KitProps, type KitController } from '../../tools/kit'
import { StableCell } from '../StableCell/StableCell'
import type { StableCellSizeProps } from '../StableCell/StableCell.prop'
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

/** 内部正文格的尺寸、样式与选择输入。 */
type TableCellProps = KitProps<{
  $styleConfig: TableCellStyleConfig
  controller: TableCellController
  props: StableCellSizeProps & {
    /** 当前格是否接受选择。 */
    selectable?: boolean
    /** 必填。选择当前格，记录及索引由 Table 解释。 */
    onSelect: () => void
  }
}>

/** 表头独立解释样式，尺寸行为交给 StableCell。 */
type TableHeaderProps = KitProps<{
  $styleConfig: TableHeaderStyleConfig
  controller: TableHeaderController
  props: StableCellSizeProps
}>

/** 内部表头控制字段由统一 Kit 协议生成。 */
type TableHeaderController = KitController<{ props: TableHeaderProps }>
/** 内部正文格控制字段由统一 Kit 协议生成。 */
type TableCellController = KitController<{ props: TableCellProps }>

/**
 * 正文格只需要鼠标与键盘激活，不创建 hover／focus／pressed 状态或等待 DOM 的任务。
 * 声明保留 Plugin 层的优先级；选择资格变化只启停监听和 tabIndex，不改变输入结构。
 */
const selectableCell = createInactivePlugin<{
  selectable: Source<boolean | undefined>
  onSelect: Source<() => void>
}, {}>({
  name: 'table-cell-selection',
  // 为可选单元格绑定点击和键盘操作
  pluginCore({ pluginOptions: options, addProps }) {
    const onKeyUp: EventCallback<'keyup'> = sample => {
      if (val(options.selectable)) clickFromKeyboard(sample)
    }
    const activation = {
      click: () => { if (val(options.selectable)) val(options.onSelect)() },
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
const Header = kit<TableHeaderProps>(
  {
    name: 'TableHeader',
    componentDescription: '表格列头',
    $styleConfig: headerStyleConfig,
  },
  // 用稳定尺寸的容器承载单元格
  (props, { name }) => (
    <StableCell
      identity={props.identity}
      scope={props.scope}
      shadowProps={omitProps(props, '$styleConfig', 'identity', 'scope')}
      class={name}
      htmlProps={{ role: 'columnheader' }}
    >
      {props.children}
    </StableCell>
  ),
)

/** 正文格拥有选择交互、单元格语义及自身 Token 覆盖。 */
const Cell = kit<TableCellProps>(
  {
    name: 'TableCell',
    componentDescription: '表格单元格',
    $styleConfig: cellStyleConfig,
  },
  // 为数据格绑定选择行为
  (props, { name }) => {
    const selection_ = configPlugin(selectableCell, { selectable: props.selectable, onSelect: props.onSelect })
    return (
      <StableCell
        identity={props.identity}
        scope={props.scope}
        shadowProps={omitProps(props, '$styleConfig', 'identity', 'scope')}
        class={name}
        use={selection_}
        htmlProps={{ role: 'cell' }}
      >
        {props.children}
      </StableCell>
    )
  },
)

/**
 * 点击可能发生在坐标发布之前，按最新行列确认目标是否仍存在。
 * @param props - 选中状态和回调
 * @param coords - 最新行列映射
 * @param rowKey - 目标行标识
 * @param key - 目标列标识
 */
function selectCell(props: Pick<TableProps, 'selectableColumns' | 'onCellSelect'>, coords: CellContext['coords'], rowKey: string, key: TableColumnKey) {
  const { currentColumns, currentRows, rowKeys, rowIndexByKey } = coords
  if (!val(props.selectableColumns)?.includes(key) || !val(currentColumns).includes(key)) return
  const rows = val(currentRows)
  const rowIndex = rows === val(rowKeys) ? val(rowIndexByKey).get(rowKey) : rows.indexOf(rowKey)
  if (rowIndex !== undefined && rowIndex >= 0) {
    val(props.onCellSelect)?.({ rowKey, rowIndex, columnKey: key })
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

/**
 * 表头与正文使用同一个列宽来源和尺寸控制器。
 * @param context - 表格渲染上下文
 * @param key - 列标识
 * @param windowWork - 窗口任务调度器
 * @returns 对应列的表头节点
 * @example
 * renderHeader(context, key, windowWork) // 按正文列宽显示表头
 */
export function renderHeader(context: CellContext, key: TableColumnKey, windowWork: WindowWork) {
  const { props, memory, scope, coords: { columnIndexByKey }, layout: { columnLayout, $columnMinWidths, $styleConfig } } = context
  const headerView = windowWork.publication(() => 1)
  const render = headerView(() => val(props.renderHeader)?.(val(columnIndexByKey).get(key)!))
  const content = headerView(() => val(render()))
  return (
    <Header
      memory={memory}
      scope={scope}
      identity={{ widthKey: JSON.stringify([typeof key, key]), source: JSON.stringify(['header']) }}
      class="Table-header-cell"
      $column={val(columnIndexByKey).get(key)! + 1}
      $width={val(columnLayout).get(key)?.width}
      $minWidth={$columnMinWidths?.[key]}
      $styleConfig={$styleConfig?.$headerStyleConfig}
      style={declareTokenStyles({
        'table-first-column': val(columnIndexByKey).get(key) === 0 ? 1 : 0,
      })}
      htmlProps={{ 'aria-colindex': val(columnIndexByKey).get(key)! + 1 }}
    >
      {content()}
      {val(columnIndexByKey).get(key) === 0 && <div class="Table-corner-shadow" aria-hidden="true" />}
    </Header>
  )
}

/**
 * 只向渲染器交付仍在表内的绝对坐标。
 * @param context - 表格渲染上下文
 * @param entry - 当前行实例
 * @param key - 目标列
 * @param selectedColumn - 本行选中的列
 * @param rowView - 读取本行已发布的值
 * @returns 带交互和测量的单元格
 * @example
 * renderCell(context, entry, key, selectedColumn, rowView) // 按行列身份渲染一个格子
 */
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
  const column = state(
  // 查找仍在有效范围内的列下标
  () => {
    const index = val(columnIndexByKey).get(key)
    if (index !== undefined && index < val(props.columnCount)) return index
  })
  /**
   * 用有效的行列下标读取单元格。
   * @param read - 按行列下标取值
   * @returns 回调结果，坐标失效时为 undefined
   */
  const readCell = <T,>(read?: (row: number, column: number) => T) => {
    if (!read) return
    const r = val(entry.index)
    const c = val(column)
    if (r < val(props.rowCount) && c !== undefined) return read(r, c)
  }
  // 分开订阅渲染结果及其内容，Promise 兑现时无需再次执行渲染器。
  const render = rowView(() => readCell(val(props.renderCell)))
  const content = state(rowView(() => val(render())))
  const title = rowView(() => readCell(val(props.cellTitle)))
  const label = rowView(() => val(selectableColumns).has(key) ? readCell(val(props.cellAriaLabel)) : undefined)
  const intensity = rowView(() => readCell(val(props.cellIntensity)))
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
      $column={val(columnIndexByKey).get(key)! + 1}
      selectable={val(selectableColumns).has(key)}
      onSelect={() => selectCell(props, coords, entry.key, key)}
      $width={val(columnLayout).get(key)?.width}
      $minWidth={$columnMinWidths?.[key]}
      $intensity={intensity()}
      $styleConfig={$styleConfig?.$cellStyleConfig}
      style={declareTokenStyles({
        'table-first-column': val(columnIndexByKey).get(key) === 0 ? 1 : 0,
        'table-intensity-enabled': intensity() !== undefined ? 1 : 0,
      })}
      htmlProps={attributes}
    >
      {content}
    </Cell>
  )
}

/**
 * 每行只订阅自己的选择状态，可见行优先发布。
 * @param context - 表格渲染上下文
 * @param entry - 要呈现的行实例
 * @param windowWork - 窗口任务调度器
 * @param viewport - 当前可见范围
 * @returns 只含已挂载列的行节点
 * @example
 * renderRow(context, entry, windowWork, viewport) // 只创建当前行需要的格子
 */
export function renderRow(context: CellContext, entry: MountedTableRow, windowWork: WindowWork, viewport: Viewport) {
  const { props, coords: { rowIndexByKey } } = context
  const rowView = windowWork.publication(
  // 判断当前行是否进入可见窗口
  () => {
    const { published, top, height } = viewport
    const index = val(entry.index)
    return published && index >= published.geometry.rows.findIndexAt(top) &&
      index <= published.geometry.rows.findIndexAt(top + height) ? 1 : 2
  }, () => val(rowIndexByKey).has(entry.key))
  const selectedColumn = state(rowView(
  // 判断当前单元格是否选中
  () => {
    const selection = val(props.cellSelection)
    return selection?.rowIndex === val(entry.index) ? selection.columnKey : undefined
  }))
  /** 同键行的身份与角色固定，只有绝对行号在重排时更新。 */
  const attributes = {
    role: 'row',
    'data-row-key': entry.key,
    get 'aria-rowindex'() { return val(entry.index) + (val(props.renderHeader) ? 2 : 1) },
  } satisfies HTMLPropsRecord
  return (
    <Piv
      class="Table-row"
      style={declareTokenStyles({ 'table-cell-row': val(entry.index) + (val(props.renderHeader) ? 2 : 1) })}
      htmlProps={attributes}
    >
      <For each={entry.columns.readOrderedKeys()} keyed={key => key}>
        {key => renderCell(context, entry, untrack(key), selectedColumn, rowView)}
      </For>
    </Piv>
  )
}

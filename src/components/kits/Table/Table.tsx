/**
 * Table 将调用方选定的记录和列呈现为二维表格。
 *
 * 根据 StableCell 的尺寸组织 Grid 布局和无障碍行列，处理表格的列宽与滚动。
 *
 * 启用二维虚拟渲染时，浏览器滚动已有内容，Table 待滚动结束后优先交付当前可见行列。
 */
import { createEffect, createState, source, onCleanup, state, For, val, untrack, omitProps, withDefault, type Val, type Source } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { Block } from '../Block/Block'
import type { HTMLPropsRecord } from '../../Piv/html-props'
import { kit, type KitComponent, type KitProps, type KitController } from '../../tools/kit'
import { bindStyleConfig } from '../../tools/styleConfig'
import { clickFromKeyboard } from '../../plugins/kits/clickable/clickable'
import { createInactivePlugin } from '../../plugins/tools/createInactivePlugin'
import type { EventCallback } from '../../Piv/on/event-listeners'
import type { JSXable } from '../../tools/toJSX'
import {
  tablePropDefinition,
  componentName,
  type TableColumnKey,
  type TableProps,
  type TableController,
  type TableComponent,
} from './Table.prop'
import {
  tableStyleConfig,
  tableCellStyleConfig,
  tableHeaderStyleConfig,
  tableWindowStyleConfig,
  type TableCellStyleConfig,
  type TableHeaderStyleConfig,
} from './Table.style'
import { createTableAxis } from './tableAxis'
import { createTableWorkScheduler } from './tableWorkScheduler'
import { createTableMounts, type MountedTableRow, type TableDataRow } from './tableMounts'
import { readTableStyle } from './tableColumnLayout'
import { resolveTableColumnWidth, tableColumnTrack, allocateTableColumnWidth } from './tableColumnLayout'
import { StableCell } from '../StableCell/StableCell'
import { stableCellPropDefinition, type StableCellProps } from '../StableCell/StableCell.prop'
import { createStableCellMemory } from '../StableCell/stableCellMemory'

/** 表格单元格只向尺寸容器提交记忆身份及就绪状态。 */
type TableCellSizeProps = Pick<StableCellProps, 'identity' | 'memory' | 'scope' | 'ready'>

/** 内部正文格的尺寸、样式与选择输入。 */
type TableCellProps = TableCellSizeProps & KitProps<{ $styleConfig: TableCellStyleConfig; controller: TableCellController }> & {
  /** 当前格是否接受选择。 */
  selectable?: Source<boolean | undefined>
  /** 选择当前格，记录及索引由 Table 解释。 */
  onSelect?: () => void
}

/** 表头独立解释样式，尺寸行为交给 StableCell。 */
type TableHeaderProps = TableCellSizeProps & KitProps<{ $styleConfig: TableHeaderStyleConfig; controller: TableHeaderController }>

/** 正文格仅增加选择输入，尺寸字段仍沿用 StableCell 的输入协议。 */
const tableCellPropDefinition = { ...stableCellPropDefinition, selectable: 'source', onSelect: 'only-through-prop' } as const
/** 内部表头控制字段由统一 Kit 协议生成。 */
type TableHeaderController = KitController<{ props: TableHeaderProps; propDefinition: typeof stableCellPropDefinition }>
/** 内部正文格控制字段由统一 Kit 协议生成。 */
type TableCellController = KitController<{ props: TableCellProps; propDefinition: typeof tableCellPropDefinition }>

/**
 * 正文格只需要鼠标与键盘激活，不创建 hover／focus／pressed 状态或等待 DOM 的任务。
 * 声明保留 Plugin 层的优先级；选择资格变化只启停监听和 tabIndex，不改变输入结构。
 */
const selectableCell = createInactivePlugin<{
  selectable: Source<boolean | undefined>
  onSelect(): void
}, {}>({
  name: 'tableCellSelection',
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

/** 表头格拥有列头语义与自身 Token 覆盖，保持在 Table 文件内部。 */
const TableHeader: KitComponent<{ props: TableHeaderProps; controller: TableHeaderController }> = kit(
  {
    name: 'TableHeader',
    componentDescription: '表格列头',
    propDefinition: stableCellPropDefinition,
    $styleConfig: tableHeaderStyleConfig,
  },
  (props, { name }) => (
    <StableCell shadowProps={omitProps(props, '$styleConfig')} class={name} htmlProps={{ role: 'columnheader' }}>
      {props.children}
    </StableCell>
  ),
)

/** 正文格拥有选择交互、单元格语义及自身 Token 覆盖。 */
const TableCell: KitComponent<{ props: TableCellProps; controller: TableCellController }> = kit(
  {
    name: 'TableCell',
    componentDescription: '表格单元格',
    propDefinition: tableCellPropDefinition,
    $styleConfig: tableCellStyleConfig,
  },
  (props, { name }) => {
    const selection = selectableCell({ selectable: props.selectable, onSelect: () => props.onSelect?.() })
    return (
      <StableCell
        shadowProps={omitProps(props, '$styleConfig')}
        class={name}
        is={selection}
        htmlProps={{ role: 'cell' }}
      >
        {props.children}
      </StableCell>
    )
  },
)

/** 当前期望的二维窗口，终点不含。 */
interface TableRange {
  /** 首行索引。 */
  rowStart: number
  /** 末行排他索引。 */
  rowEnd: number
  /** 普通列首项，首列另外常驻。 */
  columnStart: number
  /** 普通列末项排他索引。 */
  columnEnd: number
}

/** 未提供持久身份的普通表格本页序号。 */
let tableSequence = 0

/**
 * 以同一条尺寸、身份和发布链维护普通及虚拟模式。
 */
const tableComponent: KitComponent<{
  props: TableProps<TableDataRow, TableColumnKey>
  controller: TableController<TableDataRow, TableColumnKey>
}> = kit(
  {
    name: componentName,
    componentDescription: '按列展示记录',
    propDefinition: tablePropDefinition,
  },
  (props, { name }) => {
    /** 输入随业务更新，只有本表负责的呈现通过停滚后的检查点交付。 */
    const windowWork = createTableWorkScheduler(planWindow, () => !!props.virtual)
    const tableView = windowWork.publication(() => 0)
    const records = state(tableView(() => val(props.data)))
    const keys = state(tableView(() => val(props.keys)))
    /** 当前滚动宿主。 */
    const root = createState<HTMLElement | undefined>(undefined, { ownedWrite: true })
    /** 尺寸发布次数，实际尺寸只在 StableCell 保存。 */
    const revision = createState(0, { ownedWrite: true })
    /** 表格视口的布局条件。 */
    const $viewportWidth = createState(0, { ownedWrite: true })
    /** 浏览器已分配的列宽。虚拟滚动和行高记忆应与屏幕上的列边界一致。 */
    const $allocatedWidths = createState<number[]>([], {
      ownedWrite: true,
      equals: (before, next) => before.length === next.length && before.every(($width, index) => $width === next[index]),
    })
    /** 当前 rem 的像素尺寸，虚拟列用它把阅读档位转换为滚动坐标。 */
    const rootFontSize = createState(Number.parseFloat(getComputedStyle(document.documentElement).fontSize), { ownedWrite: true })
    /** 普通表格无需调用方额外提供记录身份。 */
    const localKey = 'table-' + ++tableSequence
    /** 普通模式以原始记录身份维持节点。 */
    const localRowKeys = new Map<TableDataRow, string>()
    /** 普通记录本页序号。 */
    let rowSequence = 0

    /**
     * 取得原始记录的稳定身份，不使用窗口内序号。
     */
    const rowKey = (row: TableDataRow) => {
      if (props.virtual) return props.virtual.rowKey(row)
      /** 普通模式已登记的记录身份。 */
      let key = localRowKeys.get(row)
      if (!key) {
        key = String(++rowSequence)
        localRowKeys.set(row, key)
      }
      return key
    }

    /**
     * 业务完整列顺序。
     */
    const requestedColumns = withDefault(keys, (): TableColumnKey[] => Object.keys(val(records)[0] ?? {}))
    /**
     * 完整行身份。
     */
    const requestedRows = createState(() => val(records).map(rowKey), {
      // 原记录的字段可以全换而行序不变，此时无需重造绝对索引、窗口和尺寸保留集合。
      equals: (before, next) => before.length === next.length && before.every((key, index) => key === next[index]),
    })
    /** 一次交付成对的完整行列顺序；已退出的作用域在旧坐标上先逐项释放。 */
    const coordinates = createState<{ rows: string[]; columns: TableColumnKey[] } | undefined>(undefined, { ownedWrite: true })
    const rowKeys = state(() => props.virtual ? val(coordinates)?.rows ?? val(requestedRows) : val(requestedRows))
    const columnKeys = state(() => props.virtual ? val(coordinates)?.columns ?? val(requestedColumns) : val(requestedColumns))
    /**
     * 带类型编码的完整尺寸身份。
     */
    const columnIds = source(columnKeys, keys => keys.map(key => JSON.stringify([typeof key, key])))
    /** 已交付的绝对位置与真实 Grid/ARIA 行号共用此映射。 */
    const rowIndexByKey = source(rowKeys, keys => new Map(keys.map((key, index) => [key, index])))
    /** 当前列的绝对索引。 */
    const columnIndexByKey = source(columnKeys, keys => new Map(keys.map((key, index) => [key, index])))
    /** 当前表实例归一后的配置来源，整份替换时字段节点继续跟随。 */
    const $styleConfig = state(tableView(() => readTableStyle(val(props.$styleConfig))))
    const rootStyle = bindStyleConfig(tableStyleConfig, { $styleConfig })
    /** 表头、正文和轨道按业务列键取同一份宽度来源。 */
    const $columnWidths = $styleConfig?.$columnWidths
    /** 阅读档位和内容宽度均需遵守的逐列下限。 */
    const $columnMinWidths = $styleConfig?.$columnMinWidths
    /** 按完整列顺序解释一次宽度，表头、正文与 Grid 使用同一份结果。 */
    const columnLayout = state(() => {
      /** 仅在该列未声明宽度时采用整表档位。 */
      const defaultPreset = val($styleConfig?.$defaultColumnWidth) ?? 'auto'
      return new Map(val(columnKeys).map(key => [
        key, resolveTableColumnWidth(val($columnWidths?.[key]), defaultPreset, val($columnMinWidths?.[key])),
      ]))
    })
    /** 完整列顺序同时决定 Grid 轨道和虚拟轴的下标。 */
    const orderedColumns = state(() => {
      const layout = val(columnLayout)
      return val(columnKeys).map(key => layout.get(key)!)
    })
    /** 只有明确指定 CSS 长度的列依赖浏览器的轨道解析；阅读档位由尺寸分配直接给出像素。 */
    const needsTrackRead = source(orderedColumns, columns => columns.some(column => column.width !== undefined))
    /** 保持既有持久键与布局条件。 */
    const scope = createState(
      () => {
        /** 已有记忆格式中的作用域公共部分。 */
        const parts = [
          props.virtual?.key ?? localKey,
          Math.floor(val($viewportWidth) / 32),
          val($styleConfig?.$compact),
          val($styleConfig?.$cellPadding),
          val($styleConfig?.$tableCellPadding),
          val($styleConfig?.$tableCellWhiteSpace),
          val($styleConfig?.$tableCellFontSize),
        ]
        return {
          width: JSON.stringify([parts[0], 'column', ...parts.slice(1)]),
          height: JSON.stringify([parts[0], 'row', ...parts.slice(1)]),
        }
      },
      { equals: (before, next) => before.width === next.width && before.height === next.height },
    )
    /**
     * 唯一尺寸权威；Table 不保存自然实测或均值。
     */
    const memory = createStableCellMemory(() => revision.set(value => value + 1), () => windowWork.moving)
    /** 窗口按完整几何安排格子。首次实测就绪后，即使尺寸与历史完全相同，也要从采样格扩展到当前视口。 */
    const geometry = createState(
      () => {
        val(revision)
        /** 各列宽度约束与 StableCell 的自然宽估计逐项对应。 */
        const columns = val(orderedColumns)
        /** 由 Grid 解释的显式 CSS 宽度，可包含 rem 或 calc。 */
        const cssWidths = val(needsTrackRead) ? val($allocatedWidths) : undefined
        /** 将阅读档位换算为与自然尺寸相同的 CSS 像素。 */
        const pixelsPerRem = val(rootFontSize)
        const $layoutSizes = memory.read(val(columnIds), val(rowKeys), {
          groups: columns.map((_, index) => (index === 0 ? 'first-column' : 'data-column')),
          allocateWidths: (estimates, minimums) => estimates.map((width, index) =>
            allocateTableColumnWidth(columns[index], width, minimums[index], pixelsPerRem, cssWidths?.[index]),
          ),
        })
        return {
          measured: memory.measured,
          rows: createTableAxis($layoutSizes.heights),
          columns: createTableAxis($layoutSizes.widths),
          widths: $layoutSizes.widths,
          heights: $layoutSizes.heights,
        }
      },
      {
        equals: (before, next) =>
          before.measured === next.measured &&
          before.widths.length === next.widths.length &&
          before.heights.length === next.heights.length &&
          before.widths.every((size, index) => size === next.widths[index]) &&
          before.heights.every((size, index) => size === next.heights[index]),
      },
    )
    /** 视图和逐格调度共用同一份挂载身份。 */
    const mounts = createTableMounts({
      data: records,
      rowOrder: rowIndexByKey,
      columnKeys,
      columnOrder: columnIndexByKey,
      root,
    })
    /** 当前原生滚动位置。 */
    let top = 0
    /** 当前横向位置。 */
    let left = 0
    /** 上一次实际停在滚动末端的位置。轨道估计含小数，浏览器逐轨取整后其总和可能不同。 */
    let bottomAnchor: number | undefined
    let rightAnchor: number | undefined
    /** 前一观察时间。 */
    let timestamp = 0
    /** 前进方向的有限预留。 */
    let verticalLead = 0
    /** 横向有限预留。 */
    let horizontalLead = 0
    /** 已准备的有效视口高度。 */
    let height = 0
    /** 已准备的有效视口宽度。 */
    let width = 0
    /** 当前表头高度。 */
    let headerHeight = 0
    /** 当前固定首列遮挡。 */
    let firstWidth = 0
    /** 几何更新前的轴与身份。 */
    let published: { geometry: Val<typeof geometry>; rows: string[]; columns: TableColumnKey[] } | undefined
    /**
     * 由当前位置选择可见矩形与更大的预建区域，供后续多个浏览器任务续做。
     */
    function planWindow() {
      if (!props.virtual) return []
      const shown = val(coordinates)
      const requested = { rows: val(requestedRows), columns: val(requestedColumns) }
      if (shown?.rows !== requested.rows || shown.columns !== requested.columns) {
        const removals = mounts.retireMissing(new Set(requested.rows), new Set(requested.columns))
        return [...removals, {
          key: 'coordinates', structure: true,
          publish() { coordinates.set(requested); windowWork.invalidate() },
        }]
      }
      /** 用完整行身份交付记录，也用它判断离屏旧行。 */
      const rows = val(rowKeys)
      /** 列顺序包含当前尚未挂载的列。 */
      const columns = val(columnKeys)
      /** 本次目标和最后发布的覆盖边界须对应同一次尺寸分配。 */
      const axes = val(geometry)
      /** 冷启动只准备首批尺寸样本；之后在视口前后各预留一屏并计入滚动方向。 */
      const range: TableRange = axes.measured ? {
        rowStart: axes.rows.findIndexAt(Math.max(0, top - height - verticalLead)),
        rowEnd: Math.min(rows.length, axes.rows.findIndexAt(top + 2 * height + verticalLead) + 1),
        columnStart: Math.max(0, axes.columns.findIndexAt(Math.max(0, left + firstWidth - width - horizontalLead)) - 1),
        columnEnd: Math.min(columns.length - 1, axes.columns.findIndexAt(left + firstWidth + 2 * width + horizontalLead)),
      } : {
        rowStart: 0,
        rowEnd: Math.min(1, rows.length),
        columnStart: 0,
        columnEnd: Math.min(1, columns.length - 1),
      }
      /** 可见矩形独立于更大的预建目标，固定首列在横向滚动时仍常驻。 */
      const visibleStart = Math.max(1, axes.columns.findIndexAt(left + firstWidth))
      const visibleEnd = Math.min(range.columnEnd + 1, axes.columns.findIndexAt(left + firstWidth + width) + 1)
      const visibleRows = {
        start: Math.min(range.rowEnd, axes.rows.findIndexAt(top)),
        end: Math.min(range.rowEnd, axes.rows.findIndexAt(top + height) + 1),
      }
      const first = columns.slice(0, 1)
      const members = mounts.windowMembers({
        rowKeys: rows, range, visibleRows,
        visibleColumns: first.concat(columns.slice(visibleStart, visibleEnd)),
        columns: first.concat(columns.slice(1 + range.columnStart, 1 + range.columnEnd)),
      })
      return members
    }

    /** 浏览器自己移动已有画面，直到原生 scrollend 才读取新视口、更新需求和恢复任务。 */
    function stopScrolling(element: HTMLElement) {
      if (!windowWork.moving) return
      const now = performance.now()
      const nextTop = element.scrollTop
      const nextLeft = element.scrollLeft
      if (nextTop !== top) bottomAnchor = nextTop > 0 && element.scrollHeight - element.clientHeight - nextTop <= 1 ? nextTop : undefined
      if (nextLeft !== left) rightAnchor = nextLeft > 0 && element.scrollWidth - element.clientWidth - nextLeft <= 1 ? nextLeft : undefined
      const elapsed = Math.max(1, now - timestamp)
      verticalLead = Math.min(height, Math.abs(nextTop - top) * 120 / elapsed)
      horizontalLead = Math.min(width, Math.abs(nextLeft - left) * 120 / elapsed)
      top = nextTop
      left = nextLeft
      windowWork.resume()
      memory.resumeMeasurements()
      requestLayoutRead?.()
    }

    createEffect(
      () => [val(rowKeys), val(columnIds), val(scope)] as const,
      ([rows, columns, layoutScope]) => {
        memory.use(layoutScope)
        memory.retain(
          new Set(columns),
          new Set(rows),
          new Set([JSON.stringify(['header']), ...rows.map(key => JSON.stringify(['row', key]))]),
        )
        windowWork.invalidate()
      },
    )
    createEffect(
      () => {
        const element = val(root)
        const next = val(geometry)
        const rows = val(rowKeys)
        const columns = val(columnKeys)
        /** 当前是否要为固定首列预留横向视口。 */
        const stickyFirstColumn = val($styleConfig?.$stickyFirstColumn)
        /** 当前是否要为固定表头预留纵向视口。 */
        const stickyHeader = val($styleConfig?.$stickyHeader)
        // compute 先于轨道的 DOM 写入，保留浏览器尚未按新滚动范围裁剪的位置。
        const scrollTop = element?.scrollTop ?? 0
        const scrollLeft = element?.scrollLeft ?? 0
        /** 已经读到末端时，最后一个格子的远边才是阅读锚。滚动坐标按整数像素取整。 */
        const atBottom = scrollTop === bottomAnchor
        const atRight = scrollLeft === rightAnchor
        return { element, next, rows, columns, stickyFirstColumn, stickyHeader, scrollTop, scrollLeft, atBottom, atRight, previous: published, previousFirstWidth: firstWidth }
      },
      ({ element, next, rows, columns, stickyFirstColumn, stickyHeader, scrollTop, scrollLeft, atBottom, atRight, previous, previousFirstWidth }) => {
        if (!element) return
        // action 在轨道渲染后恢复旧身份与偏移，避免把已裁剪的位置再次套进旧轴。
        top = scrollTop
        left = scrollLeft
        if (previous) {
          const rowIndex = previous.geometry.rows.findIndexAt(top)
          const columnIndex = previous.geometry.columns.findIndexAt(left + previousFirstWidth)
          const nextRow = rows.indexOf(previous.rows[rowIndex])
          const nextColumn = columns.indexOf(previous.columns[columnIndex])
          // 即使写入相同的 scrollTop，浏览器也会取消刚开始的原生平滑滚动。仅在锚点真的移动时校正。
          const anchoredTop = atBottom && rows.at(-1) === previous.rows.at(-1)
            ? element.scrollHeight - element.clientHeight
            : nextRow >= 0 ? next.rows.offsets[nextRow] + top - previous.geometry.rows.offsets[rowIndex]
              : Math.min(top, Math.max(0, next.rows.offsets[rows.length] - height))
          const anchoredLeft = atRight && columns.at(-1) === previous.columns.at(-1)
            ? element.scrollWidth - element.clientWidth
            : left > 0 && nextColumn >= 0 ? next.columns.offsets[nextColumn] + left - previous.geometry.columns.offsets[columnIndex]
              : nextColumn < 0 ? Math.min(left, Math.max(0, next.columns.offsets[columns.length] - width - firstWidth)) : left
          if (element.scrollTop !== anchoredTop) element.scrollTop = anchoredTop
          if (element.scrollLeft !== anchoredLeft) element.scrollLeft = anchoredLeft
          top = element.scrollTop
          left = element.scrollLeft
          bottomAnchor = top > 0 && atBottom && rows.at(-1) === previous.rows.at(-1) ? top : undefined
          rightAnchor = left > 0 && atRight && columns.at(-1) === previous.columns.at(-1) ? left : undefined
        }
          published = { geometry: next, rows, columns }
        /** 固定区域遮挡及视口仅在几何发布时读取。 */
        headerHeight = element.querySelector<HTMLElement>('.Table-header-cell')?.offsetHeight ?? 0
        firstWidth = stickyFirstColumn ? (next.widths[0] ?? 0) : 0
        width = Math.max(0, element.clientWidth - firstWidth)
        height = Math.max(0, element.clientHeight - (stickyHeader ? headerHeight : 0))
        windowWork.invalidate()
      },
    )
    /** 业务可覆盖完整模板，测量与渲染必须消费同一份轨道声明。 */
    const gridColumns = state(() => {
      const override = val($styleConfig?.$tableColumns)
      if (override !== undefined) return override
      const columns = val(orderedColumns)
      if (!props.virtual) return columns.map(tableColumnTrack).join(' ')
      const widths = val(geometry).widths
      return columns.map((column, index) => column.width === undefined ? widths[index] + 'px' : tableColumnTrack(column)).join(' ')
    })
    /** 即使总宽未变，切换档位也可能使各列边界移动。 */
    let requestLayoutRead: (() => void) | undefined
    createEffect(gridColumns, () => requestLayoutRead?.())
    createEffect(root, element => {
      if (!element) return
      /** 合并宿主与 Grid 尺寸通知的待发布帧。 */
      let resizeFrame = 0
      /**
       * 宿主大小变化单独更新布局条件。
       */
      const scheduleLayoutRead = () => {
        if (resizeFrame || windowWork.moving) return
        // 下一帧再发布布局，避免同轮状态更新使被观察 Grid 重排并引发观察循环。
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0
          if (windowWork.moving) return
          /** 观察自然内容动画时，宿主未变就不重新进入布局作用域。 */
          $viewportWidth.set(element.clientWidth)
          rootFontSize.set(Number.parseFloat(getComputedStyle(element.ownerDocument.documentElement).fontSize))
          /** 浏览器已解析的实际 Grid 轨道，包括 rem、calc 等约束。 */
          if (untrack(() => val(needsTrackRead))) {
            const $columnTracks = getComputedStyle(element.querySelector('.Table-grid')!)
              .gridTemplateColumns.split(' ')
              .map(Number.parseFloat)
            $allocatedWidths.set($columnTracks)
          }
          // 首批列宽就绪后，换行表头可再次缩矮；预建窗口使用浏览器当前实际遮挡。
          headerHeight = element.querySelector<HTMLElement>('.Table-header-cell')?.offsetHeight ?? 0
          const nextWidth = Math.max(0, element.clientWidth - firstWidth)
          const nextHeight = Math.max(0, element.clientHeight - (val($styleConfig?.$stickyHeader) ? headerHeight : 0))
          const changed = nextWidth !== width || nextHeight !== height
          width = nextWidth
          height = nextHeight
          if (changed) windowWork.invalidate()
        })
      }
      requestLayoutRead = scheduleLayoutRead
      const observer = new ResizeObserver(scheduleLayoutRead)
      observer.observe(element)
      observer.observe(element.querySelector('.Table-grid')!)
      return () => {
        requestLayoutRead = undefined
        cancelAnimationFrame(resizeFrame)
        observer.disconnect()
      }
    })
    onCleanup(() => {
      windowWork.dispose()
      memory.dispose()
    })

    /** 完整轨道承担未挂载内容的滚动空间。 */
    const $gridStyle = bindStyleConfig(tableWindowStyleConfig, {
      get $styleConfig() {
        return {
          $columns: val(gridColumns),
          $rows: val($styleConfig?.$tableRows) ??
            'auto ' +
            (props.virtual
              ? val(geometry).heights.map($rowHeight => `${$rowHeight}px`).join(' ')
              : 'repeat(' + val(records.length) + ',auto)'),
        }
      },
    })

    /**
     * 构造一个表头，尺寸交给同一 StableCell 控制器。
     */
    const renderHeader = <Key extends TableColumnKey,>(key: Key) => {
      const headerView = windowWork.publication(() => 1)
      const render = headerView(() => props.renderParts?.tableHead?.[key]?.(key) ?? key)
      const content = headerView(() => val(render()))
      return (
        <TableHeader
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
        </TableHeader>
      )
    }

    /** 同列所有记录共用选择资格；列或回调变更时只重建一次成员集合。 */
    const selectableColumns = state(tableView(() => new Set(props.onCellSelect ? val(props.selectableColumns) : undefined)))

    /**
     * 原始记录及绝对索引始终从完整数据取得，不绑定窗口位置。
     */
    const renderCell = <Key extends TableColumnKey,>(entry: MountedTableRow, key: Key, selectedColumn: Source<TableColumnKey | undefined>, rowView: typeof tableView) => {
      /** 这份尺寸身份随格子创建和销毁，字段值或选中状态变化都不重建它。 */
      const identity = { widthKey: JSON.stringify([typeof key, key]), source: JSON.stringify(['row', entry.key]), heightKey: entry.key }
      /** 渲染器与其返回来源分开。Promise 兑现时只更新内容，不重新调用业务渲染器。 */
      const render = rowView(() =>
        props.renderParts?.tableCell?.[key]?.(val(entry.record)[key], key, val(entry.record), val(entry.index)) ??
          (val(entry.record)[key] as JSXable))
      const content = rowView(() => val(render()))
      const title = rowView(() => props.cellTitle?.[key]?.(val(entry.record), val(entry.index)))
      const label = rowView(() => val(selectableColumns).has(key) ? props.cellAriaLabel?.[key]?.(val(entry.record), val(entry.index)) : undefined)
      const hasIntensity = rowView(() => !!props.cellIntensity?.[key])
      const intensity = rowView(() => props.cellIntensity?.[key]?.(val(entry.record), val(entry.index)))
      /** Piv 分字段订阅。更新文字标签时，列号、标题和选择属性继续保有各自的依赖。 */
      const attributes = {
        get 'aria-colindex'() { return val(columnIndexByKey).get(key)! + 1 },
        get 'attr:title'() { return title() },
        get 'data-intensity'() { return hasIntensity() },
        get 'attr:aria-label'() { return label() },
        get 'attr:aria-current'() {
          return val(selectableColumns).has(key) ? String(val(selectedColumn) === key) : undefined
        },
      }
      return (
        <TableCell
          memory={memory}
          scope={scope}
          identity={identity}
          class="Table-cell"
          selectable={val(selectableColumns).has(key)}
          onSelect={() => {
            // 点击交付业务当前的原始记录；被删行即使正在退出，也不能再触发选择。
            const current = val(props.data)
            const columns = val(props.keys) ?? Object.keys(current[0] ?? {})
            if (!columns.includes(key) || !val(props.selectableColumns)?.includes(key)) return
            const rowIndex = current.findIndex(row => rowKey(row) === entry.key)
            if (rowIndex >= 0) {
              props.onCellSelect?.({ row: current[rowIndex], rowIndex, columnKey: key })
            }
          }}
          $width={val(columnLayout).get(key)?.width}
          $minWidth={$columnMinWidths?.[key]}
          $intensity={intensity()}
          $styleConfig={$styleConfig?.$cellStyleConfig}
          htmlProps={attributes}
        >
          {/* 默认内容直接交付行中已有的字段，避免每个访问过的格子都缓存一个字段 State。 */}
          {content()}
        </TableCell>
      )
    }

    /**
     * 选择通常只从一行移到另一行。每行先选出自己的列，其他行的格子无需更新选择属性。
     */
    const renderRow = (entry: MountedTableRow) => {
      const rowView = windowWork.publication(() => {
        const index = val(entry.index)
        return published && index >= published.geometry.rows.findIndexAt(top) &&
          index <= published.geometry.rows.findIndexAt(top + height) ? 1 : 2
      }, () => mounts.synchronizeRow(entry))
      const selectedColumn = state(rowView(() => {
        const selection = val(props.cellSelection)
        return selection?.rowIndex === val(entry.index) ? selection.columnKey : undefined
      }))
      /** 同键行的身份与角色固定，只有绝对行号在重排时更新。 */
      const attributes = {
        role: 'row',
        'data-row-key': entry.key,
        get 'aria-rowindex'() { return val(entry.index) + 2 },
      } satisfies HTMLPropsRecord
      return (
        <Piv
          class="Table-row"
          htmlProps={attributes}
        >
          <For each={entry.columns.readOrderedKeys()} keyed={key => key}>
            {key => renderCell(entry, untrack(key), selectedColumn, rowView)}
          </For>
        </Piv>
      )
    }

    /** 普通表格同步对齐整表；虚拟表格只更新目标，由业务项在允许渲染时提交。 */
    createEffect(
      () => [val(records), val(requestedRows), val(requestedColumns), props.virtual] as const,
      ([records, rows, columns, virtual]) => {
        if (virtual) {
          windowWork.invalidate()
        } else {
          if (windowWork.moving) windowWork.resume()
          windowWork.invalidate()
          mounts.mountTable(records, new Map(rows.map((key, index) => [key, index])), columns)
        }
      },
    )

    return (
      <Block
        shadowProps={[props, rootStyle]}
        class={name}
        domRef={element => {
          root.set(element)
        }}
        on={{
          scroll: ({ event, element }) => {
            if (event.target !== element || !props.virtual || windowWork.moving) return
            if (element.scrollTop === top && element.scrollLeft === left) return
            timestamp = performance.now()
            windowWork.pause()
          },
          scrollend: ({ event, element }) => { if (event.target === element) stopScrolling(element) },
          focusout: () => {
            // 原本因焦点保留的格可能已位于回收游标之前。
            windowWork.invalidate()
          },
        }}
      >
        <Piv
          class="Table-grid"
          shadowProps={$gridStyle}
          htmlProps={{
            'role': 'table',
            'aria-rowcount': val(rowKeys.length) + 1,
            'aria-colcount': columnKeys.length,
          }}
        >
          <Piv class="Table-header" htmlProps={{ 'role': 'row', 'aria-rowindex': 1 }}>
            <For each={mounts.readHeaderKeys()} keyed={key => key}>
              {key => renderHeader(untrack(key))}
            </For>
          </Piv>
          <Piv class="Table-body" htmlProps={{ role: 'rowgroup' }}>
            <For each={mounts.readRows()}>
              {renderRow}
            </For>
          </Piv>
        </Piv>
      </Block>
    )
  },
)

/**
 * 公开入口保留记录、字段及实例控制的泛型关系。
 * 集合只暴露共同字段；FNKit 可变数组快照的泛型结构不能直接表达这项收窄。
 */
export const Table: TableComponent = tableComponent as unknown as TableComponent

/**
 * Table 是对象记录的语义表格组件。
 *
 * 将对象记录呈现为语义表格，排序、筛选与分页由调用方组织。
 *
 * 内容部件替换保留原始记录，不改变表格的原生结构。
 */
/**
 * TODO：大数据量下滚动仍明显卡顿，性能还有很大问题。
 * 后续仅在 UIKit 项目内处理，请在前端 Table「大数据」示例中自行观察并定位。
 * 示例入口：/examples/table，1000 行 × 100 个指标列。
 */
import { createEffect, createState, onCleanup, onMount, state, For, Show, untrack, val, withDefault, type JSX } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent } from '../../tools/kit'

import type { JSXable } from '../../tools/toJSX'
import { bindStyleConfig } from '../../tools/styleConfig'
import { clickable } from '../../plugins/kits/clickable/clickable'

import {
  tablePropDefinition,
  componentName,
  type TableProps,
  type TableController,
  type TableComponent,
} from './Table.prop'
import { tableStyleConfig, tableCellStyleConfig, tableWindowStyleConfig } from './Table.style'
import { createTableAxis, aggregateTableSizes } from './tableAxis'
import { getElementSizeMemory } from '@/capabilities/sizeMemory/sizeMemory'

/** 运行实现读取同构记录，具体字段类型由公开泛型入口保持。 */
type TableDataRow = Record<PropertyKey, unknown>

/**
 * 按列维护原生表格结构，内容渲染器取得原始行和值。
 */
const tableComponent: KitComponent<{
  props: TableProps<TableDataRow, PropertyKey>
  controller: TableController<TableDataRow, PropertyKey>
}> = kit(
  {
    name: componentName,
    componentDescription: '按列展示记录',
    propDefinition: tablePropDefinition,
    $styleConfig: tableStyleConfig,
  },
  (props, { name }) => {
    /** 表格滚动容器。 */
    const root = createState<HTMLElement | undefined>(undefined, { ownedWrite: true })
    /** 表格容器宽度，用于布局作用域和列估计。 */
    const viewportWidth = createState(0, { ownedWrite: true })
    /** 实测或历史贡献变更时触发几何重算。 */
    const revision = createState(0, { ownedWrite: true })
    /** 冷启动时由首批内容估计的行高、普通列宽和首列宽。 */
    const bootstrap = createState({ rowHeight: 1, columnWidth: 1, firstColumnWidth: 1 }, { ownedWrite: true })
    /** 业务提供的完整列顺序，缺省取首行字段。 */
    const columnKeys = withDefault(props.keys, () => pickTableColumnKeys(val(props.data)))
    /**
     * 将原始列身份编码为持久尺寸键，保留类型与原值。
     */
    const encodeSizeKey = (key: PropertyKey) => JSON.stringify([typeof key, key])
    /**
     * 取得当前虚拟实例、轴与布局条件对应的尺寸记录。
     */
    const getSizeMemory = (axis: 'row' | 'column') => {
      /** 当前表格密度与内边距条件。 */
      const style = val(props.$styleConfig)
      return getElementSizeMemory(JSON.stringify([props.virtual!.key, axis, Math.floor(val(viewportWidth) / 32), style?.$compact, style?.$cellPadding]))
    }
    /** 完整数据中的稳定行身份。 */
    const rowIds = state(() => props.virtual ? val(props.data).map(row => props.virtual!.rowKey(row)) : [])
    /** 稳定行身份到完整数据绝对行号的映射。 */
    const rowIndexByKey = state(() => new Map(val(rowIds).map((key, index) => [key, index])))
    /** 完整列顺序对应的尺寸身份。 */
    const columnIds = state(() => val(columnKeys).map(encodeSizeKey))
    /** 列尺寸身份到完整列序号的映射。 */
    const columnIndexByKey = state(() => new Map(val(columnIds).map((key, index) => [key, index])))
    /**
     * 读取完整数据中的稳定行身份。
     */
    const getRowKeys = () => val(rowIds)
    /**
     * 读取完整列顺序对应的尺寸身份。
     */
    const getColumnKeys = () => val(columnIds)

    /**
     * 解开行高贡献身份，保留测量时的列宽条件。
     */
    const decodeRowMeasurement = (identity: string[]) => {
      const [rowKey, columnKey, allocatedWidth] = identity
      return { rowKey, columnKey, allocatedWidth }
    }

    /**
     * 解开列宽贡献身份，区分表头和行记录。
     */
    const decodeColumnMeasurement = (identity: string[]) => {
      const [columnKey, origin] = identity
      const [originKind, rowKey] = JSON.parse(origin) as [string, string]
      return { columnKey, originKind, rowKey }
    }

    /**
     * 判断行高贡献的原始行列是否仍在当前数据中。
     */
    const isLiveRowMeasurement = (identity: string[], liveRows: Set<string>, liveColumns: Set<string>) => {
      const { rowKey, columnKey } = decodeRowMeasurement(identity)
      return liveRows.has(rowKey) && liveColumns.has(columnKey)
    }

    /**
     * 判断列宽贡献的列及其来源行是否仍在当前数据中。
     */
    const isLiveColumnMeasurement = (identity: string[], liveRows: Set<string>, liveColumns: Set<string>) => {
      const { columnKey, originKind, rowKey } = decodeColumnMeasurement(identity)
      return liveColumns.has(columnKey) && (originKind !== 'row' || liveRows.has(rowKey))
    }
    /** 一次完整布局的身份、坐标轴与已有实测项目。 */
    type TableGeometry = {
      /** 完整数据中的行身份。 */
      rowKeys: string[]
      /** 完整列顺序中的尺寸身份。 */
      columnKeys: string[]
      /** 行的累计像素位置。 */
      rowAxis: ReturnType<typeof createTableAxis>
      /** 列的累计像素位置。 */
      columnAxis: ReturnType<typeof createTableAxis>
      /** 已有符合当前列宽条件的实测行。 */
      measuredRowKeys: Set<string>
      /** 已有实测贡献的列。 */
      measuredColumnKeys: Set<string>
    }
    /** 根据当前已测贡献和冷启动估计得到的完整几何。 */
    const geometry = state((): TableGeometry => {
      val(revision)
      if (!props.virtual) return { rowKeys: [], columnKeys: [], rowAxis: createTableAxis([], {}, 1), columnAxis: createTableAxis([], {}, 1), measuredRowKeys: new Set(), measuredColumnKeys: new Set() }
      const rows = getRowKeys()
      const columns = getColumnKeys()
      const liveRows = new Set(rows)
      const liveColumns = new Set(columns)
      const columnSizes = aggregateTableSizes(getSizeMemory('column').sizes,
        identity => isLiveColumnMeasurement(identity, liveRows, liveColumns))
      const column = createTableAxis(columns, columnSizes, val(bootstrap).columnWidth, true, val(bootstrap).firstColumnWidth)
      /** 当前列身份到几何序号的映射，用于核对行高的列宽条件。 */
      const geometryColumnIndexByKey = new Map(columns.map((key, index) => [key, index]))
      /** 符合当前列宽的各行实测高度。 */
      const rowSizes = aggregateTableSizes(getSizeMemory('row').sizes, identity => {
        const { columnKey, allocatedWidth } = decodeRowMeasurement(identity)
        const index = geometryColumnIndexByKey.get(columnKey)
        return index !== undefined && Math.round(column.offsets[index + 1] - column.offsets[index]) === Number(allocatedWidth)
      })
      return { rowKeys: rows, columnKeys: columns, rowAxis: createTableAxis(rows, rowSizes, val(bootstrap).rowHeight), columnAxis: column, measuredRowKeys: new Set(Object.keys(rowSizes)), measuredColumnKeys: new Set(Object.keys(columnSizes)) }
    })
    /**
     * 读取当前行轴的完整累计坐标。
     */
    const getRowAxis = () => val(geometry).rowAxis
    /**
     * 读取当前列轴的完整累计坐标。
     */
    const getColumnAxis = () => val(geometry).columnAxis
    /** 当前挂载的行区间，终点不含。 */
    const rowRange = createState({ start: 0, end: 1 }, { ownedWrite: true })
    /** 普通列挂载区间，终点不含；首列独立常驻。 */
    const columnRange = createState({ start: 0, end: 1 }, { ownedWrite: true })
    /**
     * 返回当前有效行窗口的起点，数据缩短时保持区间有效。
     */
    const getWindowRowStart = () => {
      const range = val(rowRange)
      const count = val(props.data).length
      return props.virtual ? Math.min(range.start, Math.max(0, count - Math.max(1, range.end - range.start))) : 0
    }
    /**
     * 返回当前有效行窗口的排他终点。
     */
    const getWindowRowEnd = () => props.virtual ? Math.min(val(props.data).length, Math.max(getWindowRowStart() + 1, val(rowRange).end)) : val(props.data).length
    /**
     * 返回普通列窗口的起点，索引不包含常驻首列。
     */
    const getWindowColumnStart = () => {
      const range = val(columnRange)
      const count = Math.max(0, val(columnKeys).length - 1)
      return props.virtual ? Math.min(range.start, Math.max(0, count - Math.max(1, range.end - range.start))) : 0
    }
    /**
     * 返回普通列窗口的排他终点，索引不包含常驻首列。
     */
    const getWindowColumnEnd = () => props.virtual ? Math.min(Math.max(0, val(columnKeys).length - 1), Math.max(getWindowColumnStart() + 1, val(columnRange).end)) : Math.max(0, val(columnKeys).length - 1)
    /** 当前窗口保留的原始行记录。 */
    const visibleRows = state(() => val(props.data).slice(getWindowRowStart(), getWindowRowEnd()))
    /** 列身份和选择资格由同一条目发布与退出。 */
    const columns = state(() => {
      const selectable = props.onCellSelect ? val(props.selectableColumns) : undefined
      return val(columnKeys).map(key => ({ key, selectable: !!selectable?.includes(key) }))
    })
    /** 首列与窗口内普通列组成的挂载列。 */
    const visibleColumns = state(() => {
      const all = val(columns)
      return props.virtual ? [...all.slice(0, 1), ...all.slice(1 + getWindowColumnStart(), 1 + getWindowColumnEnd())] : all
    })
    /** 完整列轴决定虚拟表格的总宽与布局方式。 */
    const tableWindowStyle = bindStyleConfig(tableWindowStyleConfig, { $styleConfig: state(() => props.virtual
      ? { $fixed: true, $width: getColumnAxis().offsets[val(columnKeys).length] } : undefined) })
    /**
     * 读取指定列在当前几何中的分配宽度。
     */
    const getColumnWidth = (key: PropertyKey) => {
      const index = val(columnIndexByKey).get(encodeSizeKey(key))!
      const offsets = getColumnAxis().offsets
      return offsets[index + 1] - offsets[index]
    }
    /**
     * 读取指定行在当前几何中的分配高度。
     */
    const getRowHeight = (row: TableDataRow) => {
      const index = val(rowIndexByKey).get(props.virtual!.rowKey(row))!
      const offsets = getRowAxis().offsets
      return offsets[index + 1] - offsets[index]
    }
    /**
     * 读取指定列序号在完整轴中的起始坐标。
     */
    const getColumnOffset = (index: number) => getColumnAxis().offsets[index]
    /**
     * 读取指定行序号在完整轴中的起始坐标。
     */
    const getRowOffset = (index: number) => getRowAxis().offsets[index]
    /** 已挂载单元格到其原始行列身份的映射。 */
    const cellIdentityByElement = new Map<HTMLElement, { column: PropertyKey; row?: TableDataRow }>()
    /** 等待下一次批量测量的单元格。 */
    const dirty = new Set<HTMLElement>()
    /** 被观察元素到所属单元格的映射。 */
    const cellByObservedElement = new Map<Element, HTMLElement>()
    /** 只用于读取字体字符宽度的绘图上下文。 */
    const fontContext = document.createElement('canvas').getContext('2d')!
    /** 字体到最低可读宽度的缓存。 */
    const readableWidthByFont = new Map<string, number>()
    /** 测量虚拟列最低可读宽度的字符数。 */
    const readableCharacters = 12

    /**
     * 按字体取得最低可读宽度，重复测量共享同一结果。
     */
    const measureReadableWidth = (font: string) => {
      /** 当前字体对应的缓存宽度。 */
      let width = readableWidthByFont.get(font)
      if (width === undefined) {
        fontContext.font = font
        width = fontContext.measureText('0'.repeat(readableCharacters)).width
        readableWidthByFont.set(font, width)
      }
      return width
    }
    /** 最近完成滚动锚点提交的几何快照。 */
    let publishedGeometry: TableGeometry | undefined
    /** 各单元格当前的内容揭示动画。 */
    const animationByCell = new WeakMap<Element, Animation>()
    /** 本轮内容实测变化的行身份。 */
    const changedContentRows = new Set<string>()
    /** 本轮内容实测变化的列身份。 */
    const changedContentColumns = new Set<string>()
    /** 当前布局作用域内的尺寸观察器。 */
    let cellObserver: ResizeObserver | undefined
    /** 待执行的批量测量动画帧。 */
    let measurementFrameId = 0
    /**
     * 发布本轮已改变的尺寸贡献，由几何提交统一维护锚点。
     */
    const updateSizes = (change: () => boolean) => {
      if (change()) revision.set(value => value + 1)
    }
    /**
     * 测量同一行文本片段的联合宽度，不把相邻文字当作独立列宽。
     */
    const measureTextWidth = (element: HTMLElement) => {
      /** 每条文字行最左和最右的屏幕坐标。 */
      const lines = new Map<number, { left: number; right: number }>()
      /** 逐个读取文字节点，避免块级外框反映分配宽度。 */
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const range = document.createRange()
        range.selectNodeContents(walker.currentNode)
        for (const rect of range.getClientRects()) {
          const line = Math.round(rect.top)
          const previous = lines.get(line)
          lines.set(line, { left: Math.min(previous?.left ?? rect.left, rect.left), right: Math.max(previous?.right ?? rect.right, rect.right) })
        }
      }
      return Math.max(0, ...[...lines.values()].map(line => line.right - line.left))
    }
    /**
     * 批量测量脏单元格的自然内容，并提交行列贡献。
     */
    const measureCells = () => {
      if (!props.virtual) return
      /** 本批次列宽贡献及其编码身份。 */
      const widths = new Map<string, number>()
      /** 本批次行高贡献及其测量时列宽。 */
      const heights = new Map<string, number>()
      for (const element of dirty) {
        const item = cellIdentityByElement.get(element)
        if (!item) continue
        const css = getComputedStyle(element)
        const allocation = element.querySelector<HTMLElement>('.Table-allocation')
        /** 自然内容所处外框的样式；表头直接使用单元格样式。 */
        const boxStyle = allocation ? getComputedStyle(allocation) : css
        /** 外框左右内边距及边框，单位为 CSS 像素。 */
        const horizontalInsets = parseFloat(boxStyle.paddingLeft) + parseFloat(boxStyle.paddingRight) + parseFloat(boxStyle.borderLeftWidth) + parseFloat(boxStyle.borderRightWidth)
        const naturalWidth = measureTextWidth(element)
        const columnKey = encodeSizeKey(item.column)
        const overflow = element.scrollWidth > element.clientWidth ? element.scrollWidth : 0
        const readable = measureReadableWidth(css.font)
        const width = Math.max(naturalWidth + horizontalInsets, overflow, readable)
        const origin = item.row ? JSON.stringify(['row', props.virtual.rowKey(item.row)]) : JSON.stringify(['header'])
        widths.set(JSON.stringify([columnKey, origin]), width)
        if (item.row) {
          const rowKey = props.virtual.rowKey(item.row)
          const content = element.querySelector<HTMLElement>('.Table-natural-content')!
          const allocationStyle = getComputedStyle(allocation!)
          /** 分配壳上下内边距及边框，单位为 CSS 像素。 */
          const verticalInsets = parseFloat(allocationStyle.paddingTop) + parseFloat(allocationStyle.paddingBottom) + parseFloat(allocationStyle.borderTopWidth) + parseFloat(allocationStyle.borderBottomWidth)
          const height = content.offsetHeight + verticalInsets
          heights.set(JSON.stringify([rowKey, columnKey, String(Math.round(element.getBoundingClientRect().width))]), height)
        }
      }
      dirty.clear()
      updateSizes(() => {
        let changed = false
        for (const [key, value] of widths) if (value > 0) {
          const rounded = Math.ceil(value)
          const previous = getSizeMemory('column').sizes[key]
          if (previous !== undefined && previous !== rounded) changedContentColumns.add((JSON.parse(key) as string[])[0])
          changed = getSizeMemory('column').remember(key, rounded) || changed
        }
        for (const [key, value] of heights) if (value > 0) {
          const rounded = Math.ceil(value)
          const previous = getSizeMemory('row').sizes[key]
          if (previous !== undefined && previous !== rounded) changedContentRows.add((JSON.parse(key) as string[])[0])
          changed = getSizeMemory('row').remember(key, rounded) || changed
        }
        return changed
      })
    }
    /**
     * 记录旧布局中的可见行列及其相对滚动位置，供新布局恢复阅读位置。
     */
    const getScrollAnchor = (before: TableGeometry, element: HTMLElement, stickyFirstColumn: boolean) => {
      /** 原始纵向滚动位置。 */
      const oldTop = element.scrollTop
      /** 原始横向滚动位置。 */
      const oldLeft = element.scrollLeft
      /** 旧布局中可见锚行的序号。 */
      const anchorRowIndex = before.rowAxis.findIndexAt(oldTop)
      /** 旧布局中未被固定首列遮住的锚列序号。 */
      const anchorColumnIndex = before.columnAxis.findIndexAt(oldLeft + (stickyFirstColumn ? before.columnAxis.offsets[1] : 0))
      return {
        oldTop,
        oldLeft,
        rowKey: before.rowKeys[anchorRowIndex],
        columnKey: before.columnKeys[anchorColumnIndex],
        rowScrollOffset: oldTop - before.rowAxis.offsets[anchorRowIndex],
        columnScrollOffset: oldLeft - before.columnAxis.offsets[anchorColumnIndex],
      }
    }

    /**
     * 已测行列因内容变化而改变尺寸时，揭示新内容而不缩放字形。
     */
    const revealChangedContent = (before: TableGeometry, next: TableGeometry, rowKey: (row: TableDataRow) => string) => {
      for (const [cell, item] of cellIdentityByElement) {
        const columnKey = encodeSizeKey(item.column)
        const oldColumnIndex = before.columnKeys.indexOf(columnKey)
        const newColumnIndex = next.columnKeys.indexOf(columnKey)
        let rightClipPercent = 0
        let bottomClipPercent = 0
        if (changedContentColumns.has(columnKey) && before.measuredColumnKeys.has(columnKey) && next.measuredColumnKeys.has(columnKey) && oldColumnIndex >= 0 && newColumnIndex >= 0) {
          const oldWidth = before.columnAxis.offsets[oldColumnIndex + 1] - before.columnAxis.offsets[oldColumnIndex]
          const newWidth = next.columnAxis.offsets[newColumnIndex + 1] - next.columnAxis.offsets[newColumnIndex]
          rightClipPercent = Math.abs(newWidth - oldWidth) / Math.max(oldWidth, newWidth) * 100
        }
        if (item.row) {
          const key = rowKey(item.row)
          const oldRowIndex = before.rowKeys.indexOf(key)
          const newRowIndex = next.rowKeys.indexOf(key)
          if (changedContentRows.has(key) && before.measuredRowKeys.has(key) && next.measuredRowKeys.has(key) && oldRowIndex >= 0 && newRowIndex >= 0) {
            const oldHeight = before.rowAxis.offsets[oldRowIndex + 1] - before.rowAxis.offsets[oldRowIndex]
            const newHeight = next.rowAxis.offsets[newRowIndex + 1] - next.rowAxis.offsets[newRowIndex]
            bottomClipPercent = Math.abs(newHeight - oldHeight) / Math.max(oldHeight, newHeight) * 100
          }
        }
        if (!rightClipPercent && !bottomClipPercent) continue
        const content = item.row ? cell.querySelector<HTMLElement>('.Table-natural-content')! : cell
        animationByCell.get(cell)?.cancel()
        animationByCell.set(cell, content.animate(
          [{ clipPath: `inset(0 ${rightClipPercent}% ${bottomClipPercent}% 0)` }, { clipPath: 'inset(0)' }],
          { duration: 160, easing: 'ease-out' },
        ))
      }
    }

    /**
     * 把旧锚点映射到新坐标，保留横向原点并更新滚动速度基准。
     */
    const restoreScrollAnchor = (element: HTMLElement, next: TableGeometry, anchor: ReturnType<typeof getScrollAnchor>) => {
      /** 同一锚行在新布局中的序号。 */
      const nextRowIndex = next.rowKeys.indexOf(anchor.rowKey)
      /** 同一锚列在新布局中的序号。 */
      const nextColumnIndex = next.columnKeys.indexOf(anchor.columnKey)
      if (nextRowIndex >= 0) element.scrollTop = next.rowAxis.offsets[nextRowIndex] + anchor.rowScrollOffset
      if (anchor.oldLeft > 0 && nextColumnIndex >= 0)
        element.scrollLeft = next.columnAxis.offsets[nextColumnIndex] + anchor.columnScrollOffset
      previousTop += element.scrollTop - anchor.oldTop
      previousLeft += element.scrollLeft - anchor.oldLeft
      scheduleViewportUpdate(element)
    }

    /**
     * 行列身份实际退出后删除其尺寸贡献，离屏不会触发清理。
     */
    const forgetRemovedMeasurements = (next: TableGeometry, rowMemory: ReturnType<typeof getElementSizeMemory>, columnMemory: ReturnType<typeof getElementSizeMemory>) => {
      /** 当前完整数据中的行身份。 */
      const liveRows = new Set(next.rowKeys)
      /** 当前完整列序中的身份。 */
      const liveColumns = new Set(next.columnKeys)
      for (const key of Object.keys(rowMemory.sizes)) {
        const identity = JSON.parse(key) as string[]
        if (!isLiveRowMeasurement(identity, liveRows, liveColumns)) rowMemory.forget(key)
      }
      for (const key of Object.keys(columnMemory.sizes)) {
        const identity = JSON.parse(key) as string[]
        if (!isLiveColumnMeasurement(identity, liveRows, liveColumns)) columnMemory.forget(key)
      }
    }

    createEffect(() => [props.virtual, val(geometry), val(root), val(props.$styleConfig)?.$stickyFirstColumn,
      props.virtual ? getSizeMemory('row') : undefined, props.virtual ? getSizeMemory('column') : undefined] as const,
    ([config, next, element, sticky, rowMemory, columnMemory]) => {
      if (!config) {
        for (const cell of cellIdentityByElement.keys()) animationByCell.get(cell)?.cancel()
        publishedGeometry = undefined
        return
      }
      /** 提交前的已发布布局。 */
      const before = publishedGeometry
      if (before && element) {
        const anchor = getScrollAnchor(before, element, Boolean(sticky))
        revealChangedContent(before, next, config.rowKey)
        restoreScrollAnchor(element, next, anchor)
      }
      if (before && (next.rowKeys !== before.rowKeys || next.columnKeys !== before.columnKeys))
        forgetRemovedMeasurements(next, rowMemory!, columnMemory!)
      publishedGeometry = next
      changedContentRows.clear()
      changedContentColumns.clear()
    })
    /**
     * 将单元格及其自然内容登记到当前尺寸观察器。
     */
    const observeCell = (element: HTMLElement) => {
      for (const target of [element, ...element.children, ...element.querySelectorAll('.Table-natural-content')]) {
        cellByObservedElement.set(target, element)
        cellObserver?.observe(target)
      }
    }
    /**
     * 接管已挂载单元格，登记身份并开始观察。
     */
    const registerCell = (element: HTMLElement, column: PropertyKey, row?: TableDataRow) => {
      cellIdentityByElement.set(element, { column, row })
      dirty.add(element)
      observeCell(element)
    }
    /**
     * 卸载单元格时释放观察与动画，保留已测尺寸事实。
     */
    const unregisterCell = (element: HTMLElement) => {
      animationByCell.get(element)?.cancel()
      cellIdentityByElement.delete(element)
      dirty.delete(element)
      for (const [target, owner] of cellByObservedElement) if (owner === element) {
        cellByObservedElement.delete(target)
        cellObserver?.unobserve(target)
      }
    }
    createEffect(() => [val(root), props.virtual, val(viewportWidth), val(props.$styleConfig)?.$compact, val(props.$styleConfig)?.$cellPadding,
      props.virtual ? getSizeMemory('row') : undefined, props.virtual ? getSizeMemory('column') : undefined] as const,
    ([element, config, width, , , rowMemory, columnMemory]) => {
      if (!element || !config || !width) return
      /** 历史读取是否仍属于当前布局作用域。 */
      let active = true
      void Promise.all([rowMemory!.loaded, columnMemory!.loaded]).then(([rows, columns]) => {
        if (active) updateSizes(() => {
          const liveRows = new Set(getRowKeys())
          const liveColumns = new Set(getColumnKeys())
          const currentRows = rows && Object.fromEntries(Object.entries(rows).filter(([key]) => {
            return isLiveRowMeasurement(JSON.parse(key) as string[], liveRows, liveColumns)
          }))
          const currentColumns = columns && Object.fromEntries(Object.entries(columns).filter(([key]) => {
            return isLiveColumnMeasurement(JSON.parse(key) as string[], liveRows, liveColumns)
          }))
          rowMemory!.restore(currentRows)
          columnMemory!.restore(currentColumns)
          return true
        })
      })
      /**
       * 合并当前观察波中的单元格测量。
       */
      const scheduleMeasurement = () => {
        cancelAnimationFrame(measurementFrameId)
        measurementFrameId = requestAnimationFrame(measureCells)
      }
      cellObserver = new ResizeObserver(entries => {
        for (const entry of entries) {
          const owner = cellByObservedElement.get(entry.target)
          if (owner) dirty.add(owner)
        }
        scheduleMeasurement()
      })
      /** 内容变化与尺寸观察共用同一批测量。 */
      const contentObserver = new MutationObserver(records => {
        for (const record of records) {
          const element = record.target instanceof Element ? record.target : record.target.parentElement
          const cell = element?.closest<HTMLElement>('th,td')
          if (cell && cellIdentityByElement.has(cell)) dirty.add(cell)
        }
        if (dirty.size) scheduleMeasurement()
      })
      contentObserver.observe(element, { childList: true, characterData: true, subtree: true })
      for (const cell of cellIdentityByElement.keys()) observeCell(cell)
      return () => {
        active = false
        contentObserver.disconnect()
        cellObserver?.disconnect()
        cellObserver = undefined
        cancelAnimationFrame(measurementFrameId)
      }
    })
    /** 等待发布视口窗口的动画帧。 */
    let viewportFrameId = 0
    /** 滚动结束后回收多余窗口内容的计时器。 */
    let recycleTimer: ReturnType<typeof setTimeout> | undefined
    /** 上次窗口发布后的纵向位置。 */
    let previousTop = 0
    /** 上次窗口发布后的横向位置。 */
    let previousLeft = 0
    /** 上次窗口发布的时间戳。 */
    let previousScrollTimestamp = 0
    /**
     * 按当前视口和滚动速度合并发布二维预渲染窗口。
     */
    const scheduleViewportUpdate = (element: HTMLElement) => {
      cancelAnimationFrame(viewportFrameId)
      viewportFrameId = requestAnimationFrame(now => {
        const top = element.scrollTop
        const left = element.scrollLeft
        const first = element.querySelector<HTMLElement>('thead th:not(.Table-column-spacer)')
        const stickyColumn = val(props.$styleConfig)?.$stickyFirstColumn ? first?.getBoundingClientRect().width ?? 0 : 0
        const stickyHeader = val(props.$styleConfig)?.$stickyHeader ? first?.getBoundingClientRect().height ?? 0 : 0
        const height = Math.max(0, element.clientHeight - stickyHeader)
        const width = Math.max(0, element.clientWidth - stickyColumn)
        const visibleLeft = left + stickyColumn
        const elapsed = Math.max(1, now - previousScrollTimestamp)
        const vertical = top - previousTop
        const horizontal = left - previousLeft
        viewportWidth.set(element.clientWidth)
        const row = getRowAxis()
        const column = getColumnAxis()
        const forwardRows = Math.min(height, Math.abs(vertical) / elapsed * 120)
        const forwardColumns = Math.min(width, Math.abs(horizontal) / elapsed * 120)
        const nextRows = { start: row.findIndexAt(Math.max(0, top - height - (vertical < 0 ? forwardRows : 0))),
          end: Math.min(val(props.data).length, row.findIndexAt(top + 2 * height + (vertical > 0 ? forwardRows : 0)) + 1) }
        const nextColumns = { start: Math.max(0, column.findIndexAt(Math.max(0, visibleLeft - width - (horizontal < 0 ? forwardColumns : 0))) - 1),
          end: Math.min(val(columnKeys).length - 1, column.findIndexAt(visibleLeft + 2 * width + (horizontal > 0 ? forwardColumns : 0))) }
        /**
         * 安全区仍被覆盖时保留当前窗口，否则切换到下一窗口。
         */
        const retainWindowUntilEdge = (current: { start: number; end: number }, next: { start: number; end: number }, visibleStart: number, visibleEnd: number) =>
          current.start <= visibleStart && current.end >= visibleEnd ? current : next
        rowRange.set(retainWindowUntilEdge(val(rowRange), nextRows, row.findIndexAt(Math.max(0, top - height)), row.findIndexAt(top + 2 * height) + 1))
        columnRange.set(retainWindowUntilEdge(val(columnRange), nextColumns, Math.max(0, column.findIndexAt(Math.max(0, visibleLeft - width)) - 1), column.findIndexAt(visibleLeft + 2 * width)))
        clearTimeout(recycleTimer)
        recycleTimer = setTimeout(() => {
          rowRange.set(nextRows)
          columnRange.set(nextColumns)
        }, 120)
        previousTop = top
        previousLeft = left
        previousScrollTimestamp = now
      })
    }
    createEffect(() => [val(root), props.virtual] as const, ([element, config]) => {
      if (!element || !config) return
      queueMicrotask(() => {
        if (!element.isConnected) return
        const row = element.querySelector<HTMLElement>('tbody tr:not(.Table-spacer) td')
        const headers = element.querySelectorAll<HTMLElement>('thead th:not(.Table-column-spacer)')
        if (!row || !headers.length) return
        /**
         * 从首批文字和字体读取初始宽高估计。
         */
        const measureInitialCell = (cell: HTMLElement) => {
          const css = getComputedStyle(cell)
          const range = document.createRange()
          const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT)
          let width = 0
          let top = Infinity
          let bottom = -Infinity
          while (walker.nextNode()) {
            range.selectNodeContents(walker.currentNode)
            for (const rect of range.getClientRects()) {
              width = Math.max(width, rect.width)
              top = Math.min(top, rect.top)
              bottom = Math.max(bottom, rect.bottom)
            }
          }
          const horizontal = parseFloat(css.paddingLeft) + parseFloat(css.paddingRight)
          const vertical = parseFloat(css.paddingTop) + parseFloat(css.paddingBottom)
          return { width: Math.max(width + horizontal, measureReadableWidth(css.font)),
            height: Math.max(top === Infinity ? 0 : bottom - top, parseFloat(css.fontSize)) + vertical }
        }
        /** 首批行内容的高度估计。 */
        const rowSample = measureInitialCell(row)
        /** 首列表头的宽度估计。 */
        const firstSample = measureInitialCell(headers[0])
        /** 普通列表头的宽度估计。 */
        const columnSample = measureInitialCell(headers[1] ?? headers[0])
        bootstrap.set({ rowHeight: rowSample.height, firstColumnWidth: firstSample.width, columnWidth: columnSample.width })
        viewportWidth.set(element.clientWidth)
        scheduleViewportUpdate(element)
      })
      /** 视口自身尺寸变化时刷新窗口。 */
      const resize = new ResizeObserver(() => scheduleViewportUpdate(element))
      resize.observe(element)
      scheduleViewportUpdate(element)
      return () => {
        resize.disconnect()
        cancelAnimationFrame(viewportFrameId)
        clearTimeout(recycleTimer)
      }
    })

    /**
     * 将当前列的配置来源与业务强度交给单元格样式解释，保留来源的持续读取。
     */
    const bindCellStyle = (
      columnKey: PropertyKey,
      getIntensity?: () => number | null | undefined,
      getHeight?: () => number | undefined,
      getWidth?: () => number | undefined,
    ) =>
      bindStyleConfig(tableCellStyleConfig, {
        $styleConfig: state(() => {
          const config = val(props.$styleConfig)
          const width = getWidth?.()
          return {
            $width: width === undefined ? val(config?.$columnWidths)?.[columnKey] : `${width}px`,
            $minWidth: width ?? val(config?.$columnMinWidths)?.[columnKey],
            $intensity: getIntensity?.(),
            $contentHeight: getHeight?.(),
          }
        }),
      })

    /**
     * 渲染一个表头，虚拟模式下由当前列几何承担布局。
     */
    const renderHeader = (columnKey: PropertyKey) => {
      /** 挂载后的实际单元格，由当前条目负责注销。 */
      let cellElement: HTMLElement
      onMount(() => registerCell(cellElement, columnKey))
      onCleanup(() => unregisterCell(cellElement))
      /** 分配宽度的标量屏障，值未变时不重发样式。 */
      const measuredWidth = state(() => props.virtual ? getColumnWidth(columnKey) : undefined)
      /**
       * 渲染当前列表头，未提供渲染器时显示列身份。
       */
      const renderHeaderContent = () => {
        const renderHead = props.renderParts?.tableHead?.[columnKey] as ((key: PropertyKey) => JSXable) | undefined
        return renderHead?.(columnKey) ?? columnKey
      }
      return <Piv as="th" domRef={element => { cellElement = element }} shadowProps={bindCellStyle(columnKey, undefined, undefined,
        () => val(measuredWidth))}>
        {renderHeaderContent()}
      </Piv>
    }

    /**
     * 渲染原始行与列对应的单元格，窗口变化时保留原行号与列身份。
     */
    const renderCell = (row: TableDataRow, index: () => number, column: () => { key: PropertyKey; selectable: boolean }) => {
      const columnKey = untrack(column).key
      /** 挂载后的实际单元格，由当前条目负责注销。 */
      let cellElement: HTMLElement
      onMount(() => registerCell(cellElement, columnKey, row))
      onCleanup(() => unregisterCell(cellElement))
      /**
       * 读取原始记录的绝对行号，虚拟窗口移动不改变该结果。
       */
      const getRowIndex = () => props.virtual ? val(rowIndexByKey).get(props.virtual.rowKey(row))! : index()
      /** 分配宽度的标量屏障，值未变时不重发样式。 */
      const measuredWidth = state(() => props.virtual ? getColumnWidth(columnKey) : undefined)
      /** 分配高度的标量屏障，值未变时不重发样式。 */
      const measuredHeight = state(() => props.virtual ? getRowHeight(row) : undefined)
      /** 当前列条目是否允许选择。 */
      const canSelect = () => column().selectable
      const cellClickable = clickable({ onClick: () => { props.onCellSelect?.({ row, rowIndex: getRowIndex(), columnKey }) } })
      /** 当前格是否对应调用方持有的选择。 */
      const isSelected = state(() => {
        const current = val(props.cellSelection)
        return current?.rowIndex === getRowIndex() && current.columnKey === columnKey
      })
      /** 当前列是否提供强度表达。 */
      const hasIntensity = state(() => !!props.cellIntensity?.[columnKey])
      /** 当前格的原生提示。 */
      const title = state(() => props.cellTitle?.[columnKey]?.(row, getRowIndex()))
      /**
       * 用原始值、记录和绝对行号渲染当前格内容。
       */
      const renderCellContent = () => {
        const renderer = props.renderParts?.tableCell?.[columnKey] as
          ((value: unknown, key: PropertyKey, row: TableDataRow, index: number) => JSXable) | undefined
        return renderer?.(row[columnKey], columnKey, row, getRowIndex()) ?? (row[columnKey] as JSXable)
      }
      return <Piv as="td" class={props.virtual ? 'Table-virtual-cell' : undefined}
        domRef={element => { cellElement = element }}
        is={canSelect() ? cellClickable : undefined}
        shadowProps={bindCellStyle(columnKey, () => props.cellIntensity?.[columnKey]?.(row, getRowIndex()),
          () => val(measuredHeight),
          () => val(measuredWidth))}
        htmlProps={{
          'attr:title': title,
          'data-intensity': hasIntensity,
          'attr:aria-label': state(() => canSelect() ? props.cellAriaLabel?.[columnKey]?.(row, getRowIndex()) : undefined),
          'attr:aria-current': state(() => canSelect() ? String(val(isSelected)) : undefined),
        }}>
        {props.virtual
          ? <Piv class="Table-allocation"><Piv class="Table-natural-content">{renderCellContent()}</Piv></Piv>
          : renderCellContent()}
      </Piv>
    }

    return (
      <Piv shadowProps={props} class={name} domRef={element => { root.set(element) }}
        on={{ scroll: ({ element }) => { if (props.virtual) scheduleViewportUpdate(element) } }}>
        <Piv as="table" shadowProps={tableWindowStyle}>
          <Piv as="thead">
            <Piv as="tr">
              <For each={visibleColumns} keyed={column => column.key}>{(column, index) => <>
                {renderHeader(untrack(column).key)}
                <Show when={index() === 0 && props.virtual && getWindowColumnStart() > 0}>
                  <Piv as="th" class="Table-column-spacer" htmlProps={{ colSpan: getWindowColumnStart(), 'aria-hidden': 'true' }}
                    shadowProps={bindCellStyle('', undefined, undefined, () => getColumnOffset(1 + getWindowColumnStart()) - getColumnOffset(1))} />
                </Show>
              </>}</For>
              <Show when={props.virtual && getWindowColumnEnd() < val(columnKeys).length - 1}>
                <Piv as="th" class="Table-column-spacer" htmlProps={{ colSpan: val(columnKeys).length - 1 - getWindowColumnEnd(), 'aria-hidden': 'true' }}
                  shadowProps={bindCellStyle('', undefined, undefined, () => getColumnOffset(val(columnKeys).length) - getColumnOffset(1 + getWindowColumnEnd()))} />
              </Show>
            </Piv>
          </Piv>
          <Piv as="tbody">
            <Show when={props.virtual && getWindowRowStart() > 0}>
              <Piv as="tr" class="Table-spacer" htmlProps={{ 'aria-hidden': 'true' }}>
                <Piv as="td" htmlProps={{ colSpan: val(columnKeys).length }}
                  shadowProps={bindCellStyle('', undefined, () => getRowOffset(getWindowRowStart()))} />
              </Piv>
            </Show>
            <For each={visibleRows}>
              {(row, index) => (
                <Piv as="tr">
                  <For each={visibleColumns} keyed={column => column.key}>{(column, columnIndex) => <>
                    {renderCell(row, index, column)}
                    <Show when={columnIndex() === 0 && props.virtual && getWindowColumnStart() > 0}>
                      <Piv as="td" class="Table-column-spacer" htmlProps={{ colSpan: getWindowColumnStart(), 'aria-hidden': 'true' }}
                        shadowProps={bindCellStyle('', undefined, undefined, () => getColumnOffset(1 + getWindowColumnStart()) - getColumnOffset(1))} />
                    </Show>
                  </>}</For>
                  <Show when={props.virtual && getWindowColumnEnd() < val(columnKeys).length - 1}>
                    <Piv as="td" class="Table-column-spacer" htmlProps={{ colSpan: val(columnKeys).length - 1 - getWindowColumnEnd(), 'aria-hidden': 'true' }}
                      shadowProps={bindCellStyle('', undefined, undefined, () => getColumnOffset(val(columnKeys).length) - getColumnOffset(1 + getWindowColumnEnd()))} />
                  </Show>
                </Piv>
              )}
            </For>
            <Show when={props.virtual && getWindowRowEnd() < val(props.data).length}>
              <Piv as="tr" class="Table-spacer" htmlProps={{ 'aria-hidden': 'true' }}>
                <Piv as="td" htmlProps={{ colSpan: val(columnKeys).length }}
                  shadowProps={bindCellStyle('', undefined, () => getRowOffset(val(props.data).length) - getRowOffset(getWindowRowEnd()))} />
              </Piv>
            </Show>
          </Piv>
        </Piv>
      </Piv>
    )
  },
)

/**
 * 公开记录表格，保留行、列、内容渲染器及 ref 的关联。
 */
export const Table: TableComponent = tableComponent as TableComponent

/**
 * 从第一行对象读取列 key。
 * Table 只把对象字段当作列来源，不在这里引入独立列配置系统。
 */
function pickTableColumnKeys<Row>(data: Row[]) {
  return Object.keys(data[0] ?? {}) as Array<keyof Row & string>
}

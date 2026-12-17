/**
 * 表格挂载范围的规划。
 *
 * 普通表格对齐整表成员，虚拟表格根据视口规划样本、可见格和周边预留。
 *
 * 数据重排时先退出失效身份，再发布成对的行列坐标，避免新旧索引混用。
 */
import { createEffect, val } from '@/foundation'
import type { TableColumnKey, TableProps } from './Table.prop'
import type { Coordinates } from './coordinates'
import type { Geometry, Measurements } from './geometry'
import type { Mounts } from './mounts'
import type { Viewport } from './viewport'
import type { WindowWork } from './work-scheduler'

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

/** 未测量时先挂载样本。随后优先显示可见格，并沿滚动方向预留更多内容。 */
function resolveWindow(axes: Geometry, rows: string[], columns: TableColumnKey[], viewport: Viewport) {
  const { top, left, height, width, firstWidth, verticalLead, horizontalLead } = viewport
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
  return {
    rowKeys: rows, range, visibleRows,
    visibleColumns: first.concat(columns.slice(visibleStart, visibleEnd)),
    columns: first.concat(columns.slice(1 + range.columnStart, 1 + range.columnEnd)),
  }
}

/** 先退场失效节点，再发布新坐标，最后根据视口分配挂载任务。 */
export function planWindow(coords: Coordinates, mounts: Mounts, geometry: Measurements['geometry'], viewport: Viewport, windowWork: WindowWork) {
  const { coordinates, requestedRows, requestedColumns, rowKeys, columnKeys } = coords
  const shown = val(coordinates)
  const requested = { rows: val(requestedRows), columns: val(requestedColumns) }
  if (shown?.rows !== requested.rows || shown.columns !== requested.columns) {
    const removals = mounts.retireMissing(new Set(requested.rows), new Set(requested.columns))
    return [...removals, {
      key: 'coordinates', structure: true,
      publish() { coordinates.set(requested); windowWork.invalidate() },
    }]
  }
  return mounts.windowMembers(resolveWindow(val(geometry), val(rowKeys), val(columnKeys), viewport))
}

/** 普通表格同步对齐整表；虚拟表格只更新目标，由业务项在允许渲染时提交。 */
export function syncMounts(props: Pick<TableProps, 'virtual'>, coords: Coordinates, mounts: Mounts, windowWork: WindowWork) {
  const { requestedRows, requestedColumns } = coords
  createEffect(
    () => [val(requestedRows), val(requestedColumns), props.virtual] as const,
    ([rows, columns, virtual]) => {
      if (virtual) {
        windowWork.invalidate()
      } else {
        if (windowWork.moving) windowWork.resume()
        windowWork.invalidate()
        mounts.mountAll(new Map(rows.map((key, index) => [key, index])), columns)
      }
    },
  )
}

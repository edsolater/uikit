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
import type { TableItemWork, WindowWork } from './work-scheduler'

/**
 * 未测量时先挂载样本。随后优先显示可见格，在视口上下和左右分别预留内容。
 * 同一轴的两端使用相同的预留距离，滚动越快，额外预留越多，最多增加一个视口。
 * @param axes - 行列坐标轴
 * @param rows - 按展示顺序排列的行标识
 * @param columns - 按展示顺序排列的列标识
 * @param viewport - 滚动位置和可用空间
 * @returns 可见和预留的行列范围
 * @example
 * resolveWindow(axes, rows, columns, viewport) // 首次测量前给出样本范围
 */
function resolveWindow(axes: Geometry, rows: string[], columns: TableColumnKey[], viewport: Viewport) {
  const { top, left, height, width, firstWidth, verticalLead, horizontalLead } = viewport
  // 行列范围都不含终点，首列单独常驻，不计入普通列范围。
  const range = axes.measured ? {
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

/**
 * 规划下一批任务。坐标变化时先安排回收和坐标更新，下轮再规划挂载。
 * @param coords - 行列身份
 * @param mounts - 已挂载的行列
 * @param geometry - 尺寸坐标
 * @param viewport - 可见范围
 * @param windowWork - 窗口调度器
 * @returns 本轮需要执行的窗口任务
 * @example
 * const tasks = planWindow(coords, mounts, geometry, viewport, windowWork) // 只生成任务，不立即更新页面
 */
export function planWindow(coords: Coordinates, mounts: Mounts, geometry: Measurements['geometry'], viewport: Viewport, windowWork: WindowWork): Iterable<TableItemWork> {
  const { coordinates, requestedRows, requestedColumns, rowKeys, columnKeys } = coords
  const shown = val(coordinates)
  const requested = { rows: val(requestedRows), columns: val(requestedColumns) }
  if (shown?.rows !== requested.rows || shown.columns !== requested.columns) {
    const removals = mounts.retireMissing(new Set(requested.rows), new Set(requested.columns))
    return [...removals, {
      key: 'coordinates', kind: 'structure',
      publish() { coordinates.set(requested); windowWork.invalidate() },
    }]
  }
  return mounts.windowMembers(resolveWindow(val(geometry), val(rowKeys), val(columnKeys), viewport))
}

/**
 * 普通表格同步对齐整表；虚拟表格只更新目标，由业务项在允许渲染时提交。
 * @param props - 虚拟化配置
 * @param coords - 当前行列顺序
 * @param mounts - 挂载管理器
 * @param windowWork - 窗口调度器
 * @example
 * syncMounts(props, coords, mounts, windowWork) // 普通表格一次挂载整表
 */
export function syncMounts(props: Pick<TableProps, 'virtual'>, coords: Coordinates, mounts: Mounts, windowWork: WindowWork) {
  const { requestedRows, requestedColumns } = coords
  createEffect(
    () => [val(requestedRows), val(requestedColumns), val(props.virtual)] as const,
    // 虚拟表格重排窗口，普通表格同步全部内容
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

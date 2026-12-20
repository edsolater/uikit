/**
 * 表格的原生滚动与阅读锚点。
 *
 * 滚动期间暂停表格发布，停稳后更新视口位置和预留距离。轨道变化时按行列身份恢复偏移。
 *
 * 浏览器能连续滚动已挂载内容，读者也能在尺寸或顺序更新后继续查看原位置。
 */
import { createEffect, val } from '@/foundation'
import type { EventCallback } from '../../Piv/on/event-listeners'
import type { TableProps } from './Table.prop'
import type { ColumnLayout } from './column-layout'
import type { Coordinates } from './coordinates'
import type { Geometry, Measurements } from './geometry'
import { measureViewport, type TableRoot, type Viewport } from './viewport'
import type { WindowWork } from './work-scheduler'

/**
 * 以首个可见项为锚。锚点已删除时把位置限制在剩余范围内。
 * @param previous - 旧坐标轴
 * @param next - 新坐标轴
 * @param previousKeys - 旧顺序
 * @param keys - 新顺序
 * @param offset - 原滚动位置
 * @param extent - 视口长度
 * @param fixedColumnWidth - 固定列占用的宽度
 * @returns 调整后的滚动偏移
 */
function resolveAnchorOffset<Key>(
  previous: Geometry['rows'], next: Geometry['rows'], previousKeys: Key[], keys: Key[],
  offset: number, extent: number, fixedColumnWidth?: number,
) {
  const index = previous.findIndexAt(offset + (fixedColumnWidth ?? 0))
  const target = keys.indexOf(previousKeys[index])
  if (target < 0) return Math.min(offset, Math.max(0, next.offsets[keys.length] - extent))
  // 横向仍在起点时，首列固定不应导致正文向右偏移。
  if (offset <= 0 && fixedColumnWidth !== undefined) return 0
  return next.offsets[target] + offset - previous.offsets[index]
}

/**
 * 轨道变更前记录阅读位置，渲染后按行列身份恢复偏移。
 * @param root - 表格根元素来源
 * @param viewport - 当前可见范围
 * @param coords - 行列标识
 * @param geometry - 轨道尺寸
 * @param $styleConfig - 固定行列配置
 * @param windowWork - 滚动调度器
 * @example
 * preserveScrollAnchor(root, viewport, coords, geometry, $styleConfig, windowWork) // 尺寸变化后保持阅读位置
 */
export function preserveScrollAnchor(
  root: TableRoot, viewport: Viewport, coords: Coordinates, geometry: Measurements['geometry'],
  $styleConfig: ColumnLayout['$styleConfig'], windowWork: WindowWork,
) {
  /**
   * 只写入变化的滚动坐标，按浏览器实际停留位置更新末端锚点。
   * @param element - 表格滚动容器
   * @param anchoredTop - 目标纵坐标
   * @param anchoredLeft - 目标横坐标
   * @param keepBottom - 是否继续贴底
   * @param keepRight - 是否继续贴右
   * @example
   * applyAnchor(element, 0, 0, false, false) // 回到起点并清除末端锚点
   */
  function applyAnchor(element: HTMLElement, anchoredTop: number, anchoredLeft: number, keepBottom: boolean, keepRight: boolean) {
    // 即使写入相同的 scrollTop，浏览器也会取消原生平滑滚动。
    if (element.scrollTop !== anchoredTop) element.scrollTop = anchoredTop
    if (element.scrollLeft !== anchoredLeft) element.scrollLeft = anchoredLeft
    viewport.top = element.scrollTop
    viewport.left = element.scrollLeft
    viewport.bottomAnchor = viewport.top > 0 && keepBottom ? viewport.top : undefined
    viewport.rightAnchor = viewport.left > 0 && keepRight ? viewport.left : undefined
  }

  const { rowKeys, columnKeys } = coords
  createEffect(
    // 收集布局、滚动位置和行列信息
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
      const atBottom = scrollTop === viewport.bottomAnchor
      const atRight = scrollLeft === viewport.rightAnchor
      return {
        element, next, rows, columns, stickyFirstColumn, stickyHeader, scrollTop, scrollLeft, atBottom, atRight,
        previous: viewport.published, previousFirstWidth: viewport.firstWidth,
      }
    },
    // 根据新布局调整视口和滚动位置
    ({ element, next, rows, columns, stickyFirstColumn, stickyHeader,
      scrollTop, scrollLeft, atBottom, atRight, previous, previousFirstWidth }) => {
      if (!element) return
      // action 在轨道渲染后恢复旧身份与偏移，避免把已裁剪的位置再次套进旧轴。
      viewport.top = scrollTop
      viewport.left = scrollLeft
      if (previous) {
        const keepBottom = atBottom && rows.at(-1) === previous.rows.at(-1)
        const keepRight = atRight && columns.at(-1) === previous.columns.at(-1)
        const anchoredTop = keepBottom
          ? element.scrollHeight - element.clientHeight
          : resolveAnchorOffset(previous.geometry.rows, next.rows, previous.rows, rows, scrollTop, viewport.height)
        const anchoredLeft = keepRight
          ? element.scrollWidth - element.clientWidth
          : resolveAnchorOffset(
              previous.geometry.columns, next.columns, previous.columns, columns,
              scrollLeft, viewport.width + previousFirstWidth, previousFirstWidth,
            )
        applyAnchor(element, anchoredTop, anchoredLeft, keepBottom, keepRight)
      }
      viewport.published = { geometry: next, rows, columns }
      viewport.firstWidth = stickyFirstColumn ? (next.widths[0] ?? 0) : 0
      measureViewport(element, viewport, stickyHeader)
      windowWork.invalidate()
    },
  )
}

/**
 * 原生滚动时暂停交付，停稳后按位移和耗时调整预留范围。
 * @param props - 表格输入
 * @param viewport - 可见范围
 * @param windowWork - 窗口调度器
 * @param memory - 尺寸记录
 * @param requestRead - 停稳后重新读取布局
 * @returns 滚动及停止滚动的事件声明
 * @example
 * createScrollEvents(props, viewport, windowWork, memory, requestRead) // 滚动时暂停窗口发布
 */
export function createScrollEvents(
  props: Pick<TableProps, 'virtual'>, viewport: Viewport, windowWork: WindowWork,
  memory: Measurements['memory'], requestRead: () => void,
) {
  // 开始滚动时暂停窗口更新
  const scroll: EventCallback<'scroll'> = ({ event, element }) => {
    if (event.target !== element || !val(props.virtual) || windowWork.moving) return
    if (element.scrollTop === viewport.top && element.scrollLeft === viewport.left) return
    viewport.timestamp = performance.now()
    windowWork.pause()
  }
  // 待查：原生滚动专项曾在 scrollend 前后记录到单帧未完整呈现，尚未定位到具体调用。
  // 停稳后更新滚动方向和预留范围，恢复渲染
  const scrollend: EventCallback<'scrollend'> = ({ event, element }) => {
    if (event.target !== element || !windowWork.moving) return
    const now = performance.now()
    const nextTop = element.scrollTop
    const nextLeft = element.scrollLeft
    if (nextTop !== viewport.top) viewport.bottomAnchor = nextTop > 0 && element.scrollHeight - element.clientHeight - nextTop <= 1 ? nextTop : undefined
    if (nextLeft !== viewport.left) viewport.rightAnchor = nextLeft > 0 && element.scrollWidth - element.clientWidth - nextLeft <= 1 ? nextLeft : undefined
    const elapsed = Math.max(1, now - viewport.timestamp)
    viewport.verticalLead = Math.min(viewport.height, Math.abs(nextTop - viewport.top) * 120 / elapsed)
    viewport.horizontalLead = Math.min(viewport.width, Math.abs(nextLeft - viewport.left) * 120 / elapsed)
    viewport.top = nextTop
    viewport.left = nextLeft
    windowWork.resume()
    memory.resumeMeasurements()
    requestRead()
  }
  // 失焦后，之前因焦点保留的离屏格可以回收。
  return { scroll, scrollend, focusout: () => windowWork.invalidate() }
}

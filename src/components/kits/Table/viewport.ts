/**
 * 供表格规划窗口的视口读数。
 *
 * 观察表格宿主和 Grid，量出固定区域之外可用的范围，并读回浏览器解析的轨道宽度。
 *
 * 窗口范围取决于实际布局，固定表头和首列也会改变正文的可见空间。
 */
import { createEffect, createState, untrack, val, type Source } from '@/foundation'
import type { TableColumnKey } from './Table.prop'
import type { ColumnLayout, createGridStyle } from './column-layout'
import type { Geometry, Measurements } from './geometry'
import type { WindowWork } from './work-scheduler'

/** 滚动与布局观察共同使用的浏览器读数，每张表独立保存。 */
export interface Viewport {
  top: number
  left: number
  width: number
  height: number
  firstWidth: number
  timestamp: number
  verticalLead: number
  horizontalLead: number
  bottomAnchor?: number
  rightAnchor?: number
  published?: { geometry: Geometry; rows: string[]; columns: TableColumnKey[] }
}

/** 随挂载提供的表格滚动宿主。 */
export type TableRoot = Source<HTMLElement | undefined>

/**
 * 为每张表单独记录视口和滚动位置。
 * @returns 一份新记录，各项初值都是 0
 */
export function createViewport(): Viewport {
  return {
    top: 0, left: 0, width: 0, height: 0, firstWidth: 0, timestamp: 0, verticalLead: 0, horizontalLead: 0,
  }
}

/**
 * 测量正文可见区域，只扣除已固定的首列宽度和表头高度。
 * @param element - 滚动容器
 * @param viewport - 保存测量结果
 * @param stickyHeader - 表头是否固定
 * @returns 可见范围是否变化
 */
export function measureViewport(element: HTMLElement, viewport: Viewport, stickyHeader: boolean | undefined) {
  const headerHeight = stickyHeader ? element.querySelector<HTMLElement>('.Table-header-cell')?.offsetHeight ?? 0 : 0
  const width = Math.max(0, element.clientWidth - viewport.firstWidth)
  const height = Math.max(0, element.clientHeight - headerHeight)
  const changed = width !== viewport.width || height !== viewport.height
  viewport.width = width
  viewport.height = height
  return changed
}

/**
 * 合并尺寸通知，并在卸载时取消尚未交付的测量。
 * @param root - 根节点来源
 * @param viewport - 可见范围
 * @param layout - 列布局
 * @param measurements - 尺寸测量结果
 * @param gridColumns - 网格列轨道声明
 * @param windowWork - 窗口调度器
 * @returns 视口宽度和主动测量入口
 * @example
 * observeLayout(root, viewport, layout, measurements, gridColumns, windowWork) // 布局变化时合并测量请求
 */
export function observeLayout(
  root: TableRoot, viewport: Viewport, layout: ColumnLayout, measurements: Measurements,
  gridColumns: ReturnType<typeof createGridStyle>['gridColumns'], windowWork: WindowWork,
) {
  const { $styleConfig, needsTrackRead } = layout
  const { rootFontSize, $allocatedWidths } = measurements
  /** 表格视口的布局条件。 */
  const $viewportWidth = createState(0, { ownedWrite: true })
  /** 即使总宽未变，切换档位也可能使各列边界移动。 */
  let requestLayoutRead: (() => void) | undefined
  createEffect(gridColumns, () => requestLayoutRead?.())
  // 监听表格容器和网格尺寸
  createEffect(root, element => {
    if (!element) return
    /** 合并宿主与 Grid 尺寸通知的待发布帧。 */
    let resizeFrame = 0
    /**
     * 宿主大小变化单独更新布局条件。
     * @example
     * scheduleLayoutRead() // 下一次测量前合并重复请求
     */
    const scheduleLayoutRead = () => {
      if (resizeFrame || windowWork.moving) return
      // 下一帧再发布布局，避免同轮状态更新使被观察 Grid 重排并引发观察循环。
      resizeFrame = requestAnimationFrame(
      // 合并同帧尺寸变化，滚动中暂缓更新
      () => {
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
        if (measureViewport(element, viewport, val($styleConfig?.$stickyHeader))) windowWork.invalidate()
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
  return { $viewportWidth, requestRead: () => requestLayoutRead?.() }
}

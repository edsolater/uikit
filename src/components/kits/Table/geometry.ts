/**
 * 行高与列宽构成的表格几何。
 *
 * 划定尺寸记忆的适用范围，保留有效身份，并按已分配尺寸建立两条坐标轴。
 *
 * 离屏格尚未挂载时，Grid 和窗口规划仍需依据整表尺寸确定位置。
 */
import { createEffect, createState, onCleanup, val, type Source, type Val } from '@/foundation'
import { createStableCellMemory } from '../StableCell/stableCellMemory'
import type { TableProps } from './Table.prop'
import { createAxis } from './axis'
import { allocateColumnWidth, type ColumnLayout } from './column-layout'
import type { Coordinates } from './coordinates'
import type { WindowWork } from './work-scheduler'

/** 未提供持久身份的普通表格本页序号。 */
let instanceSequence = 0

/**
 * 表格身份和排版条件共同确定 StableCell 尺寸记忆的适用范围。
 * @param props - 表格身份与布局输入
 * @param $styleConfig - 影响排版的样式
 * @param $viewportWidth - 视口宽度
 * @returns 当前布局的尺寸记录标识
 * @example
 * createSizeScope(props, $styleConfig, $viewportWidth) // 区分不同布局的历史尺寸
 */
export function createSizeScope(props: Pick<TableProps, 'virtual'>, $styleConfig: ColumnLayout['$styleConfig'], $viewportWidth: Source<number>) {
  /** 普通表格无需调用方额外提供记录身份。 */
  const localKey = 'table-' + ++instanceSequence
  return createState(
    // 按表格身份和尺寸划分测量记录
    () => {
      /** 已有记忆格式中的作用域公共部分。 */
      const parts = [
        val(props.virtual)?.key ?? localKey,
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
}

/**
 * 把浏览器分配的轨道宽度与内容尺寸合并成两条完整的坐标轴。
 * @param coords - 行列位置
 * @param layout - 列宽布局
 * @param windowWork - 本表的窗口调度器
 * @returns 网格坐标与尺寸测量能力
 * @example
 * createGeometry(coords, layout, windowWork) // 生成行列两条坐标轴
 */
export function createGeometry(coords: Coordinates, layout: ColumnLayout, windowWork: WindowWork) {
  const { columnIds, rowKeys } = coords
  const { orderedColumns, needsTrackRead } = layout
  /** 尺寸发布次数，实际尺寸只在 StableCell 保存。 */
  const revision = createState(0, { ownedWrite: true })
  /** 浏览器已分配的列宽。虚拟滚动和行高记忆应与屏幕上的列边界一致。 */
  const $allocatedWidths = createState<number[]>([], {
    ownedWrite: true,
    equals: (before, next) => before.length === next.length && before.every(($width, index) => $width === next[index]),
  })
  /** 当前 rem 的像素尺寸，虚拟列用它把阅读档位转换为滚动坐标。 */
  const rootFontSize = createState(Number.parseFloat(getComputedStyle(document.documentElement).fontSize), { ownedWrite: true })
  /**
   * 唯一尺寸权威；Table 不保存自然实测或均值。
   */
  const memory = createStableCellMemory(() => revision.set(value => value + 1), () => windowWork.moving)
  /** 窗口按完整几何安排格子。首次实测就绪后，即使尺寸与历史完全相同，也要从采样格扩展到当前视口。 */
  const geometry = createState(
    // 将列宽约束应用到当前测量结果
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
        // 逐列修正估算宽度
        allocateWidths: (estimates, minimums) => estimates.map((width, index) =>
          allocateColumnWidth(columns[index], width, minimums[index], pixelsPerRem, cssWidths?.[index]),
        ),
      })
      return {
        measured: memory.measured,
        rows: createAxis($layoutSizes.heights),
        columns: createAxis($layoutSizes.widths),
        widths: $layoutSizes.widths,
        heights: $layoutSizes.heights,
      }
    },
    {
      // 比较两次测量结果，避免重复更新
      equals: (before, next) =>
        before.measured === next.measured &&
        before.widths.length === next.widths.length &&
        before.heights.length === next.heights.length &&
        before.widths.every((size, index) => size === next.widths[index]) &&
        before.heights.every((size, index) => size === next.heights[index]),
    },
  )
  onCleanup(() => memory.dispose())
  return { geometry, memory, rootFontSize, $allocatedWidths }
}

/** 尺寸记忆、浏览器测量输入和响应式几何结果。 */
export type Measurements = ReturnType<typeof createGeometry>

/** 某次发布采用的完整尺寸和坐标轴。 */
export type Geometry = Val<Measurements['geometry']>

/**
 * 行列或布局条件改变时，淘汰不再属于当前表格的尺寸记忆。
 * @param coords - 当前行列身份
 * @param scope - 布局标识
 * @param memory - 尺寸记录
 * @param windowWork - 表格任务调度器
 * @example
 * retainMeasurements(coords, scope, memory, windowWork) // 删除已退出表格的记录
 */
export function retainMeasurements(
  coords: Coordinates, scope: ReturnType<typeof createSizeScope>,
  memory: Measurements['memory'], windowWork: WindowWork,
) {
  const { rowKeys, columnIds } = coords
  // 行列或布局变化时切换测量范围
  createEffect(
    [rowKeys, columnIds, scope],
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
}

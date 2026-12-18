/**
 * 表格的列宽约束与 Grid 轨道。
 *
 * 解析配置与逐列下限，生成两种表格模式使用的轨道声明。
 *
 * 表头、正文和尺寸计算共用列宽规则，离屏列也能参与滚动坐标计算。
 */
import { state, source, val, type Source } from '@/foundation'
import { bindStyleConfig } from '../../tools/styleConfig'
import type { TableProps } from './Table.prop'
import { rootStyleConfig, windowStyleConfig, readingWidthRem, type TableColumnWidthPreset } from './Table.style'
import type { Coordinates } from './coordinates'
import type { Publication } from './work-scheduler'

/**
 * 按列覆盖优先于整表默认档位。显式 CSS 宽度同时约束列轨道和表头、正文格。
 * @param width - 本列指定宽度
 * @param defaultPreset - 表格默认宽度档位
 * @param minimum - 允许的最小宽度
 * @returns 当前列的宽度约束
 */
function resolveColumnWidth(width: string | undefined, defaultPreset: TableColumnWidthPreset, minimum = 0) {
  /** 列自身的 auto 也能覆盖整表的 wide 或 compact。 */
  const setting = width ?? defaultPreset
  if (setting === 'auto' || setting === 'compact' || setting === 'wide') {
    return { readingWidthRem: readingWidthRem[setting], minimum }
  }
  return { width: setting, minimum }
}

/**
 * 生成普通表格的 CSS 列宽。没指定宽度时，让浏览器按表头和正文的宽度排版。
 * @param column - 这一列的宽度限制
 * @returns 网格列宽，自动列用 fit-content 限制最大宽度
 */
function columnTrack(column: ReturnType<typeof resolveColumnWidth>) {
  if (column.width === undefined) return `fit-content(${column.readingWidthRem}rem)`
  return column.minimum > 0 ? `minmax(${column.minimum}px,${column.width})` : column.width
}

/**
 * 虚拟表格没有离屏格的 DOM。用 StableCell 的自然估计和阅读档位确定宽度，
 * 让轨道、滚动轴与行高记忆同时更新。显式 CSS 宽度由浏览器解析。
 * @param column - 列宽约束
 * @param naturalWidth - 内容自然宽度
 * @param contentMinimum - 内容最小宽度
 * @param rootFontSize - 换算 rem 用的根字号
 * @param cssWidth - 浏览器解析出的宽度
 * @returns 列轨道分配到的宽度
 */
export function allocateColumnWidth(
  column: ReturnType<typeof resolveColumnWidth>,
  naturalWidth: number,
  contentMinimum: number,
  rootFontSize: number,
  cssWidth?: number,
) {
  if (column.readingWidthRem === undefined) return Math.max(column.minimum, cssWidth ?? naturalWidth)
  return Math.max(column.minimum, contentMinimum, Math.min(naturalWidth, column.readingWidthRem * rootFontSize))
}

/**
 * 从本次输入读取 Table 实际使用的样式值。列字典和格子样式保留各自的键，只交付已就绪值。
 * @param config - 本轮样式配置
 * @returns 表格布局实际使用的样式
 * @example
 * readStyle(undefined) // 未提供样式时返回 undefined
 */
function readStyle<T extends object>(config: T | undefined): T | undefined {
  if (!config) return
  /**
   * 逐项读取样式字段，需要时展开嵌套声明。
   * @param object - 样式来源
   * @param nested - 是否继续读取子字段
   * @returns 按字段整理的样式
   */
  function fields(object: object, nested: boolean) {
    return Object.fromEntries(Reflect.ownKeys(object).map(
    // 读取样式字段，按需展开嵌套配置
    key => {
      const value = val(Reflect.get(object, key))
      return [key, nested && value && ['$columnWidths', '$columnMinWidths', '$cellStyleConfig', '$headerStyleConfig'].includes(String(key))
        ? fields(value, false) : value]
    }))
  }
  return fields(config, true) as T
}

/**
 * 轨道声明、表头和正文格共享同一份列宽解析结果。
 * @param props - 表格样式输入
 * @param columnKeys - 当前列标识
 * @param rootView - 按表格的发布时机读取样式
 * @returns 按列标识查询的布局信息
 * @example
 * createColumnLayout(props, columnKeys, rootView) // 表头和正文共用列宽
 */
export function createColumnLayout(props: Pick<TableProps, '$styleConfig'>, columnKeys: Coordinates['columnKeys'], rootView: Publication) {
  /** 当前表实例归一后的配置来源，整份替换时字段节点继续跟随。 */
  const $styleConfig = state(rootView(() => readStyle(val(props.$styleConfig))))
  const rootStyle = bindStyleConfig(rootStyleConfig, { $styleConfig })
  /** 表头、正文和轨道按业务列键取同一份宽度来源。 */
  const $columnWidths = $styleConfig?.$columnWidths
  /** 阅读档位和内容宽度均需遵守的逐列下限。 */
  const $columnMinWidths = $styleConfig?.$columnMinWidths
  /** 按完整列顺序解释一次宽度，表头、正文与 Grid 使用同一份结果。 */
  const columnLayout = state(
  // 合并各列宽度设置和整表默认值
  () => {
    /** 仅在该列未声明宽度时采用整表档位。 */
    const defaultPreset = val($styleConfig?.$defaultColumnWidth) ?? 'auto'
    return new Map(val(columnKeys).map(
    // 按列键计算宽度约束
    key => [
      key, resolveColumnWidth(val($columnWidths?.[key]), defaultPreset, val($columnMinWidths?.[key])),
    ]))
  })
  /** 完整列顺序同时决定 Grid 轨道和虚拟轴的下标。 */
  const orderedColumns = state(
  // 按当前列顺序排列布局结果
  () => {
    const layout = val(columnLayout)
    return val(columnKeys).map(key => layout.get(key)!)
  })
  /** 只有明确指定 CSS 长度的列依赖浏览器的轨道解析；阅读档位由尺寸分配直接给出像素。 */
  const needsTrackRead = source(orderedColumns, columns => columns.some(column => column.width !== undefined))
  return { $styleConfig, rootStyle, $columnMinWidths, columnLayout, orderedColumns, needsTrackRead }
}
/** 当前样式与整表列宽约束的响应式来源。 */
export type ColumnLayout = ReturnType<typeof createColumnLayout>

/**
 * 完整轨道为离屏内容保留滚动空间，测量与渲染消费同一份声明。
 * @param props - 表格配置
 * @param rowKeys - 当前行标识
 * @param layout - 列宽布局
 * @param geometry - 两轴累计坐标
 * @returns 列轨道和网格样式
 * @example
 * createGridStyle(props, rowKeys, layout, geometry) // 离屏行也占据滚动空间
 */
export function createGridStyle(
  props: Pick<TableProps, 'virtual' | 'renderHeader'>, rowKeys: Coordinates['rowKeys'],
  layout: ColumnLayout, geometry: Source<{ widths: number[]; heights: number[] }>,
) {
  const { $styleConfig, orderedColumns } = layout
  const gridColumns = state(
  // 优先使用显式指定的网格列宽
  () => {
    const override = val($styleConfig?.$tableColumns)
    if (override !== undefined) return override
    const columns = val(orderedColumns)
    if (!val(props.virtual)) return columns.map(columnTrack).join(' ')
    const widths = val(geometry).widths
    return columns.map((column, index) => column.width === undefined ? widths[index] + 'px' : columnTrack(column)).join(' ')
  })
  const $gridStyle = bindStyleConfig(windowStyleConfig, {
    /**
     * 提供完整网格的行列轨道。
     * @returns 根网格样式
     */
    get $styleConfig() {
      return {
        $columns: gridColumns,
        $rows: val($styleConfig?.$tableRows) ??
          (val(props.renderHeader) ? 'auto ' : '') +
          (val(props.virtual)
            ? val(geometry).heights.map($rowHeight => `${$rowHeight}px`).join(' ')
            : 'repeat(' + val(rowKeys.length) + ',auto)'),
      }
    },
  })
  return { gridColumns, $gridStyle }
}

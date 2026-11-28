/**
 * Table 的列宽声明与 Grid 轨道。
 *
 * 普通表格用 CSS 轨道表达阅读宽度。虚拟表格用同一档位约束 StableCell 的尺寸估计，
 * 使尚未挂载的列也能参与滚动坐标计算。
 */
import { val } from '@/foundation'
import { tableReadingWidthRem, type TableColumnWidthPreset } from './Table.style'

/**
 * 按列覆盖优先于整表默认档位。显式 CSS 宽度同时约束列轨道和表头、正文格。
 */
export function resolveTableColumnWidth(width: string | undefined, defaultPreset: TableColumnWidthPreset, minimum = 0) {
  /** 列自身的 auto 也能覆盖整表的 wide 或 compact。 */
  const setting = width ?? defaultPreset
  if (setting === 'auto' || setting === 'compact' || setting === 'wide') {
    return { readingWidthRem: tableReadingWidthRem[setting], minimum }
  }
  return { width: setting, minimum }
}

/**
 * 普通表格共享 Grid 轨道。浏览器衡量表头和各行正文，短列只占内容所需空间。
 */
export function tableColumnTrack(column: ReturnType<typeof resolveTableColumnWidth>) {
  if (column.width === undefined) return `fit-content(${column.readingWidthRem}rem)`
  return column.minimum > 0 ? `minmax(${column.minimum}px,${column.width})` : column.width
}

/**
 * 虚拟表格没有离屏格的 DOM。用 StableCell 的自然估计和阅读档位确定宽度，
 * 让轨道、滚动轴与行高记忆同时更新。显式 CSS 宽度由浏览器解析。
 */
export function allocateTableColumnWidth(
  column: ReturnType<typeof resolveTableColumnWidth>,
  naturalWidth: number,
  contentMinimum: number,
  rootFontSize: number,
  cssWidth?: number,
) {
  if (column.readingWidthRem === undefined) return Math.max(column.minimum, cssWidth ?? naturalWidth)
  return Math.max(column.minimum, contentMinimum, Math.min(naturalWidth, column.readingWidthRem * rootFontSize))
}

/** 从本次输入读取 Table 实际使用的样式值。列字典和格子样式保留各自的键，只交付已就绪值。 */
export function readTableStyle<T extends object>(config: T | undefined): T | undefined {
  if (!config) return
  function fields(object: object, nested: boolean) {
    return Object.fromEntries(Reflect.ownKeys(object).map(key => {
      const value = val(Reflect.get(object, key))
      return [key, nested && value && ['$columnWidths', '$columnMinWidths', '$cellStyleConfig', '$headerStyleConfig'].includes(String(key))
        ? fields(value, false) : value]
    }))
  }
  return fields(config, true) as T
}

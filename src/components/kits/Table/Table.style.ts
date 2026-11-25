/**
 * Table 的表格与单元格样式。
 *
 * 负责横向滚动、紧凑密度、列宽与单元格强度表达。
 *
 * 行内容和比例计算继续由调用方提供。
 */
import {
  rules,
  stateCondition,
  token,
  createJSSContent,
  surfaceColorTheme as surfaceColor,
  contentColorTheme as contentColor,
  accentColorTheme as brandColor,
  lineColor,
  colorMix,
  whenStuck,
} from '@/style-system'
import { joinTokens } from '@/style-system/pieces/token-factory/list'
import type { Source } from '@/foundation'
import type { StyleConfig } from '../../tools/styleConfig'
import { componentName } from './Table.prop'

/** 表格唯一的样式配置入口，列映射的字段可独立保持动态来源。 */
export interface TableStyleConfig<ColumnKey extends PropertyKey = PropertyKey> {
  /** 紧凑显示，正文保持单行并缩小内边距。 */
  $compact?: boolean
  /** 覆盖表格单元格内边距。 */
  $cellPadding?: string
  /** 各列首选宽度，省略时由原生表格布局决定。 */
  $columnWidths?: Partial<Record<ColumnKey, Source<string | undefined>>>
  /** 各列最小宽度，单位为 CSS px。 */
  $columnMinWidths?: Partial<Record<ColumnKey, Source<number | undefined>>>
  /** 固定表头；在表格自己的纵向滚动范围内生效。 */
  $stickyHeader?: boolean
  /** 固定第一列；在表格自己的横向滚动范围内生效。 */
  $stickyFirstColumn?: boolean
  /** 限制表格滚动容器的高度。 */
  $maxHeight?: string
}

/** 根作用域只解释整张表格的显示密度。 */
type TableRootStyleConfig = Pick<TableStyleConfig, '$compact' | '$cellPadding' | '$stickyHeader' | '$stickyFirstColumn' | '$maxHeight'>

/** 内部单元格绑定的标量来源，不是第二个组件 Props 入口。 */
interface TableCellStyleConfig {
  $width?: string
  $minWidth?: number
  $intensity?: number | null
  $contentHeight?: number
}

/** 在组件根提交密度差异，所有单元格继承同一份默认或覆盖。 */
export const tableStyleConfig = {
  /**
   * 紧凑模式缩小单元格空间并保持正文单行，关闭时沿用 Token 默认。
   */
  $compact: value => {
    if (value) {
      tableCellPadding.set('10px 8px')
      tableCellWhiteSpace.set('nowrap')
      tableCellFontSize.set('13px')
    }
  },
  /** 设置各单元格共享的内边距。 */
  $cellPadding: value => tableCellPadding.set(value),
  /**
   * 让表头在表格纵向滚动时保持可见。
   */
  $stickyHeader: value => {
    if (value) { tableHeaderPosition.set('sticky'); tableHeaderTop.set('0px'); tableCornerPosition.set('sticky') }
  },
  /**
   * 让第一列在表格横向滚动时保持可见并遮挡其后内容。
   */
  $stickyFirstColumn: value => {
    if (value) { tableFirstPosition.set('sticky'); tableFirstLeft.set('0px'); tableFirstSurfaceOpacity.set(1); tableCornerPosition.set('sticky') }
  },
  /**
   * 设置表格自身滚动范围的最大高度。
   */
  $maxHeight: value => tableMaxHeight.set(value),
} satisfies StyleConfig<TableRootStyleConfig>

/** 每个表头或单元格只收集自身列配置及强度来源。 */
export const tableCellStyleConfig = {
  /**
   * 覆盖当前单元格的首选宽度。
   */
  $width: value => tableColumnWidth.set(value),
  /**
   * 把当前列的最小宽度转换为 CSS 长度。
   */
  $minWidth: value => tableColumnMinWidth.set(`${value}px`),
  /**
   * 将业务比例交给当前单元格的着色表达式。
   */
  $intensity: value => tableCellIntensity.set(value ?? 0),
  /** 为延迟挂载内容保留稳定高度。 */
  $contentHeight: value => tableCellHeight.set(`${value}px`),
} satisfies StyleConfig<TableCellStyleConfig>

/** 列窗口的表格宽度与布局配置。 */
interface TableWindowStyleConfig { $width?: number; $fixed?: boolean }
/** 列窗口将完整表宽和固定布局交给原生表格。 */
export const tableWindowStyleConfig = {
  $width: (value: number) => tableWindowWidth.set(`${value}px`),
  $fixed: (value: boolean) => { if (value) { tableWindowLayout.set('fixed'); tableOverflowAnchor.set('none') } },
} satisfies StyleConfig<TableWindowStyleConfig>

const tableAddress = `.${componentName}`
const tableWindowWidth = token('100%', { name: 'table-window-width', address: tableAddress })
const tableWindowLayout = token('auto', { name: 'table-window-layout', address: tableAddress })
const tableOverflowAnchor = token('auto', { name: 'table-overflow-anchor', address: tableAddress })
/** 滚动容器与固定区域的默认值，启用时由本实例覆盖。 */
const tableMaxHeight = token('none', { name: 'table-max-height', address: tableAddress })
const tableHeaderPosition = token('static', { name: 'table-header-position', address: tableAddress })
const tableCornerPosition = token('static', { name: 'table-corner-position', address: tableAddress })
const tableHeaderTop = token('auto', { name: 'table-header-top', address: tableAddress })
const tableFirstPosition = token('static', { name: 'table-first-position', address: tableAddress })
const tableFirstLeft = token('auto', { name: 'table-first-left', address: tableAddress })
const tableFirstSurfaceOpacity = token(0, { name: 'table-first-surface-opacity', address: tableAddress })
/** 原生表格布局决定的缺省列宽，内部节点按列覆盖。 */
export const tableColumnWidth = token('auto', {
  name: 'table-column-width',
  address: tableAddress,
})
/** 缺省不额外限制列的最小宽度。 */
export const tableColumnMinWidth = token('0px', {
  name: 'table-column-min-width',
  address: tableAddress,
})
const tableCellHeight = token('auto', { name: 'table-cell-height', address: tableAddress })
/** 表格单元格的默认空间与文字密度。 */
export const tableCellPadding = token('12px', {
  name: 'table-cell-padding',
  address: tableAddress,
})
export const tableCellWhiteSpace = token('normal', {
  name: 'table-cell-white-space',
  address: tableAddress,
})
export const tableCellFontSize = token('inherit', {
  name: 'table-cell-font-size',
  address: tableAddress,
})
/** 无业务比例时采用最低着色强度。 */
export const tableCellIntensity = token(0, {
  name: 'table-cell-intensity',
  address: tableAddress,
})

const intensityColor = createJSSContent(
  resolve =>
    `rgb(from ${resolve(brandColor)} r g b / calc(0.04 + ${resolve(tableCellIntensity)} * 0.23))`,
  [brandColor, tableCellIntensity],
)

rules(tableAddress, { 'overflow': 'auto', 'max-height': tableMaxHeight })
rules(`${tableAddress} > table`, {
  'width': tableWindowWidth,
  'table-layout': tableWindowLayout,
  'overflow-anchor': tableOverflowAnchor,
  'border-collapse': 'collapse',
  'background': surfaceColor,
  'color': contentColor,
})

const virtualCell = stateCondition('&.Table-virtual-cell')
const effectivePadding = token(tableCellPadding, { name: 'table-effective-padding', address: `${tableAddress} > table > :is(thead,tbody) > tr > :is(th,td)`, state: [[virtualCell, '0']] })
const effectiveBorder = token(joinTokens(['1px', 'solid', lineColor(contentColor)], 'in-sequence'), { name: 'table-effective-border', address: `${tableAddress} > table > :is(thead,tbody) > tr > :is(th,td)`, state: [[virtualCell, '0']] })
rules(`${tableAddress} > table > :is(thead,tbody) > tr > :is(th,td)`, {
  'padding': effectivePadding,
  'white-space': tableCellWhiteSpace,
  'font-size': tableCellFontSize,
  'min-width': tableColumnMinWidth,
  'height': tableCellHeight,
  'width': tableColumnWidth,
  'border-bottom': effectiveBorder,
  'text-align': 'left',
  'vertical-align': 'top',
})
/** 虚拟格以固定分配壳隔离自然内容，几何更新前不推动表格行。 */
rules(`${tableAddress} .Table-allocation`, {
  'box-sizing': 'border-box', height: tableCellHeight, padding: tableCellPadding,
  'border-bottom': joinTokens(['1px', 'solid', lineColor(contentColor)], 'in-sequence'), overflow: 'clip',
})
rules(`${tableAddress} .Table-natural-content`, { display: 'flow-root' })
/** 行窗口占位只承担未挂载行的滚动长度。 */
rules(`${tableAddress} > table > tbody > tr.Table-spacer > td`, { padding: '0', border: '0' })
/** 列窗口占位不承担单元格内容、边框或固定行为。 */
rules(`${tableAddress} > table > :is(thead,tbody) > tr > .Table-column-spacer`, { padding: '0', border: '0', 'min-width': '0' })

const firstCell = stateCondition('&:first-child')
/** 首个表头同时参与两个方向的固定，其余表头只固定纵向。 */
const headerPosition = token(tableHeaderPosition, { name: 'table-effective-header-position', state: [[firstCell, tableCornerPosition]] })
const headerLeft = token('auto', { name: 'table-effective-header-left', state: [[firstCell, tableFirstLeft]] })
const headerLayer = token(2, { name: 'table-header-layer', state: [[firstCell, 3]] })
const headerContainerName = token('table-sticky-header', { name: 'table-header-container-name', state: [[firstCell, 'table-sticky-header table-sticky-first']] })
rules(`${tableAddress} > table > thead > tr > th:not(.Table-column-spacer)`, {
  'background': colorMix([contentColor, 0.04], surfaceColor), 'white-space': 'nowrap',
  'position': headerPosition, 'top': tableHeaderTop, 'left': headerLeft, 'z-index': headerLayer,
  'container-type': 'scroll-state', 'container-name': headerContainerName,
})
const intensity = stateCondition('&[data-intensity="true"]')
const background = token('transparent', {
  name: 'table-cell-background',
  state: [[intensity, intensityColor]],
})
const weight = token('normal', {
  name: 'table-cell-font-weight',
  state: [[intensity, '650']],
})
const color = token('inherit', {
  name: 'table-cell-color',
  state: [[intensity, contentColor]],
})
/** 首列叠加原强度颜色与可选实底，固定时仍保留业务着色。 */
const firstBackground = createJSSContent(
  resolve => `linear-gradient(${resolve(background)}, ${resolve(background)}), linear-gradient(rgb(from ${resolve(surfaceColor)} r g b / ${resolve(tableFirstSurfaceOpacity)}), rgb(from ${resolve(surfaceColor)} r g b / ${resolve(tableFirstSurfaceOpacity)}))`,
  [background, surfaceColor, tableFirstSurfaceOpacity],
)
const cellPosition = token('static', { name: 'table-effective-cell-position', state: [[firstCell, tableFirstPosition]] })
const cellLeft = token('auto', { name: 'table-effective-cell-left', state: [[firstCell, tableFirstLeft]] })
const cellLayer = token('auto', { name: 'table-cell-layer', state: [[firstCell, 1]] })
const cellBackground = token(background, { name: 'table-effective-cell-background', state: [[firstCell, 'transparent']] })
const cellBackgroundImage = token('none', { name: 'table-cell-background-image', state: [[firstCell, firstBackground]] })
rules(`${tableAddress} > table > tbody > tr:not(.Table-spacer) > td:not(.Table-column-spacer)`, {
  'background-color': cellBackground, 'background-image': cellBackgroundImage,
  'font-weight': weight,
  color,
  'position': cellPosition, 'left': cellLeft, 'z-index': cellLayer,
  'container-type': 'scroll-state', 'container-name': 'table-sticky-first',
})

/** 伪元素查询所属 sticky 单元格，只有实际吸附时才绘制边缘阴影。 */
const headerCell = `${tableAddress} > table > thead > tr > th:not(.Table-column-spacer)`
const firstColumn = `${tableAddress} > table > :is(thead,tbody) > tr:not(.Table-spacer) > :is(th,td):first-child`
const headerShadow = token('none', { name: 'table-header-shadow', state: [[whenStuck('table-sticky-header', 'top'), '0 3px 5px rgb(0 0 0 / 0.2)']] })
const firstShadow = token('none', { name: 'table-first-shadow', state: [[whenStuck('table-sticky-first', 'left'), '3px 0 5px rgb(0 0 0 / 0.2)']] })
rules([headerCell, '&::after'], { content: '""', position: 'absolute', left: '0', right: '0', bottom: '0', height: '1px', 'pointer-events': 'none', 'box-shadow': headerShadow })
rules([firstColumn, '&::before'], { content: '""', position: 'absolute', top: '0', bottom: '0', right: '0', width: '1px', 'pointer-events': 'none', 'box-shadow': firstShadow })

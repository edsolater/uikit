/**
 * Table 的 Grid 行列、固定区域和业务着色。
 *
 * 完整轨道承担滚动空间，单元格内容由 StableCell 管理。
 *
 * 布局和吸附状态留在 CSS，不随每次滚动更新样式。
 */
import {
  rules,
  stateCondition,
  token,
  createJSSContent,
  contentColorTheme as contentColor,
  accentColorTheme,
  lineColor,
  whenStuck,
  surfaceColorTheme,
  colorMix,
} from '@/style-system'
import { joinTokens } from '@/style-system/pieces/token-factory/list'
import type { Source } from '@/foundation'
import type { StyleConfig } from '../../tools/styleConfig'
import { componentName } from './Table.prop'

/** 表格唯一的公开样式配置。 */
export interface TableStyleConfig<ColumnKey extends PropertyKey = PropertyKey> {
  /** 缩小空间并保持单行。 */
  $compact?: boolean
  /** 统一单元格内边距。 */
  $cellPadding?: string
  /** 逐列首选宽度。 */
  $columnWidths?: Partial<Record<ColumnKey, Source<string | undefined>>>
  /** 逐列最小宽度，单位 CSS px。 */
  $columnMinWidths?: Partial<Record<ColumnKey, Source<number | undefined>>>
  /** 固定纵向表头。 */
  $stickyHeader?: boolean
  /** 固定横向首列。 */
  $stickyFirstColumn?: boolean
  /** 滚动宿主最大高度。 */
  $maxHeight?: string
}

/** 根配置只影响统一密度和固定区域。 */
type TableRootStyleConfig = Pick<
  TableStyleConfig,
  '$compact' | '$cellPadding' | '$stickyHeader' | '$stickyFirstColumn' | '$maxHeight'
>

/** 当前格的布局和着色贡献。 */
interface TableCellStyleConfig {
  /** 完整 Grid 列号。 */
  $column: number
  /** 完整 Grid 行号。 */
  $row: number
  /** 首选宽度。 */
  $width?: string
  /** 最小宽度。 */
  $minWidth?: number
  /** 业务强度。 */
  $intensity?: number | null
}

/** 整表完整轨道。 */
interface TableWindowStyleConfig {
  /** 完整列轨道。 */
  $columns: string
  /** 完整行轨道。 */
  $rows: string
}

/** 根选择器只匹配当前 Table，不穿透嵌套表格。 */
const address = '.' + componentName
/** 表头和首列蒙层的实例颜色来源。 */
const surfaceColor = token(surfaceColorTheme, { name: 'table-surface-color', address })
/** 完整列轨道。 */
const tableColumns = token('none', { name: 'table-columns', address })
/** 完整行轨道。 */
const tableRows = token('none', { name: 'table-rows', address })
/** 单元格默认空间。 */
export const tableCellPadding = token('12px', { name: 'table-cell-padding', address })
/** 正文换行规则。 */
export const tableCellWhiteSpace = token('normal', { name: 'table-cell-white-space', address })
/** 正文字号。 */
export const tableCellFontSize = token('inherit', { name: 'table-cell-font-size', address })
/** 首选宽度。 */
export const tableColumnWidth = token('auto', { name: 'table-column-width', address })
/** 最小宽度。 */
export const tableColumnMinWidth = token('0px', { name: 'table-column-min-width', address })
/** 强度数值。 */
export const tableCellIntensity = token(0, { name: 'table-cell-intensity', address })
/** 单格完整列号。 */
const cellColumn = token(1, { name: 'table-cell-column', address })
/** 单格完整行号。 */
const cellRow = token(1, { name: 'table-cell-row', address })
/** 滚动宿主上限。 */
const maxHeight = token('none', { name: 'table-max-height', address })
/** 表头固定开关。 */
const headerPosition = token('relative', { name: 'table-header-position', address })
/** 表头固定上边缘。 */
const headerTop = token('auto', { name: 'table-header-top', address })
/** 首列固定开关。 */
const firstPosition = token('relative', { name: 'table-first-position', address })
/** 首列固定左边缘。 */
const firstLeft = token('auto', { name: 'table-first-left', address })
/** 交叉格固定开关。 */
const cornerPosition = token('relative', { name: 'table-corner-position', address })

/** 根样式解释，不读取滚动位置。 */
export const tableStyleConfig = {
  /**
   * 紧凑显示时统一收小内容空间。
   */
  $compact: value => {
    if (value) {
      tableCellPadding.set('10px 8px')
      tableCellWhiteSpace.set('nowrap')
      tableCellFontSize.set('13px')
    }
  },
  /**
   * 覆盖统一空间。
   */
  $cellPadding: value => tableCellPadding.set(value),
  /**
   * 启用表头固定。
   */
  $stickyHeader: value => {
    if (value) {
      headerPosition.set('sticky')
      headerTop.set('0px')
      cornerPosition.set('sticky')
    }
  },
  /**
   * 启用首列固定。
   */
  $stickyFirstColumn: value => {
    if (value) {
      firstPosition.set('sticky')
      firstLeft.set('0px')
      cornerPosition.set('sticky')
    }
  },
  /**
   * 限制宿主高度。
   */
  $maxHeight: value => maxHeight.set(value),
} satisfies StyleConfig<TableRootStyleConfig>

/** 单格标量绑定，不接管 StableCell 自然内容。 */
export const tableCellStyleConfig = {
  /**
   * 完整列索引。
   */
  $column: value => cellColumn.set(value),
  /**
   * 完整行索引。
   */
  $row: value => cellRow.set(value),
  /**
   * 首选宽度。
   */
  $width: value => tableColumnWidth.set(value),
  /**
   * 最小宽度。
   */
  $minWidth: value => tableColumnMinWidth.set(String(value) + 'px'),
  /**
   * 强度数值。
   */
  $intensity: value => tableCellIntensity.set(value ?? 0),
} satisfies StyleConfig<TableCellStyleConfig>

/** 完整轨道只在几何发布时变化。 */
export const tableWindowStyleConfig = {
  /**
   * 解释列轨道。
   */
  $columns: value => tableColumns.set(value),
  /**
   * 解释行轨道。
   */
  $rows: value => tableRows.set(value),
} satisfies StyleConfig<TableWindowStyleConfig>

/** 正文格选择器。 */
const bodyCell = address + ' > .Table-grid > .Table-body > .Table-row > .Table-cell'
/** 表头格选择器。 */
const headCell = address + ' > .Table-grid > .Table-header > .Table-header-cell'
/** 第一列按完整列身份判定，与挂载顺序无关。 */
const firstColumn = stateCondition('&[aria-colindex="1"]')
/** 强度状态。 */
const hasIntensity = stateCondition('&[data-intensity="true"]')
/** 单元格业务着色。 */
const intensityColor = createJSSContent(
  resolve => 'rgb(from ' + resolve(accentColorTheme) + ' r g b / calc(0.04 + ' + resolve(tableCellIntensity) + ' * 0.23))',
  [accentColorTheme, tableCellIntensity],
)
/** 普通格透明，只有声明强度时着色。 */
const background = token('transparent', {
  name: 'table-cell-background',
  address: headCell + ',' + bodyCell,
  state: [[hasIntensity, intensityColor]],
})
/** 有强度时强调数值。 */
const weight = token('normal', { name: 'table-cell-font-weight', state: [[hasIntensity, '650']] })
/** 首列固定位置。 */
const bodyPosition = token('relative', { name: 'table-body-position', state: [[firstColumn, firstPosition]] })
/** 首列固定边缘。 */
const bodyLeft = token('auto', { name: 'table-body-left', state: [[firstColumn, firstLeft]] })
/** 首列层级。 */
const bodyLayer = token('auto', { name: 'table-body-layer', state: [[firstColumn, 1]] })
/** 首列强度已在叠层中表达，不在底色重复叠加。 */
const bodyColor = token(background, { name: 'table-body-background-color', state: [[firstColumn, 'transparent']] })
/** 只有首列参与横向吸附查询，普通格不创建无用途的 scroll-state 容器。 */
const bodyContainer = token('normal', { name: 'table-body-container-type', state: [[firstColumn, 'scroll-state']] })
/** 表头交叉格固定。 */
const effectiveHeaderPosition = token(headerPosition, {
  name: 'table-effective-header-position',
  state: [[firstColumn, cornerPosition]],
})
/** 表头交叉格横向固定。 */
const headerLeft = token('auto', { name: 'table-effective-header-left', state: [[firstColumn, firstLeft]] })
/** 表头交叉格最高层。 */
const headerLayer = token(2, { name: 'table-header-layer', state: [[firstColumn, 3]] })
/** 交叉格拥有两个具名吸附作用域。 */
const headerContainer = token('table-sticky-header', {
  name: 'table-header-container-name',
  state: [[firstColumn, 'table-sticky-header table-sticky-first']],
})

rules(address, { 'overflow': 'auto', 'max-height': maxHeight, 'overflow-anchor': 'none' })
rules(address + ' > .Table-grid', {
  'display': 'grid',
  'grid-template-columns': tableColumns,
  'grid-template-rows': tableRows,
  'min-width': '100%',
  'width': 'max-content',
  'background': 'transparent',
  'color': contentColor,
})
rules(
  address + ' > .Table-grid > :is(.Table-header,.Table-body), ' + address + ' > .Table-grid > .Table-body > .Table-row',
  { display: 'contents' },
)
rules(headCell + ',' + bodyCell, {
  'grid-column': cellColumn,
  'grid-row': cellRow,
  'padding': tableCellPadding,
  'white-space': tableCellWhiteSpace,
  'font-size': tableCellFontSize,
  'min-width': tableColumnMinWidth,
  'width': tableColumnWidth,
  'border-bottom': joinTokens(['1px', 'solid', lineColor(contentColor)], 'in-sequence'),
  'text-align': 'left',
  'align-self': 'stretch',
  'overflow-clip-margin': '8px',
})
rules(headCell, {
  'position': effectiveHeaderPosition,
  'top': headerTop,
  'left': headerLeft,
  'z-index': headerLayer,
  'background': 'transparent',
  'font-weight': 'bold',
  'white-space': 'nowrap',
  'container-type': 'scroll-state',
  'container-name': headerContainer,
})
rules(bodyCell, {
  'position': bodyPosition,
  'left': bodyLeft,
  'z-index': bodyLayer,
  'background-color': bodyColor,
  'font-weight': weight,
  'container-type': bodyContainer,
  'container-name': 'table-sticky-first',
})
/** 吸附阴影只查询对应具名容器，不引入 JS 滚动观察。 */
const headerShadow = token('none', {
  name: 'table-header-shadow',
  state: [[whenStuck('table-sticky-header', 'top'), '0 3px 5px rgb(0 0 0 / 0.2)']],
})
/** 横向首列吸附阴影。 */
const firstShadow = token('none', {
  name: 'table-first-shadow',
  state: [[whenStuck('table-sticky-first', 'left'), '3px 0 5px rgb(0 0 0 / 0.2)']],
})
/** 业务强度位于恒定表面蒙层上方，不随吸附状态改变。 */
const intensityOverlay = createJSSContent(
  resolve => 'linear-gradient(' + resolve(background) + ',' + resolve(background) + ')',
  [background],
)
rules([headCell, '&::after'], {
  'content': '""',
  'position': 'absolute',
  'left': '0',
  'right': '0',
  'bottom': '0',
  'height': '1px',
  'pointer-events': 'none',
  'box-shadow': headerShadow,
  'transition': 'box-shadow 180ms ease-out',
})
rules([headCell + ',' + bodyCell + '[aria-colindex="1"]', '&::before'], {
  'content': '""',
  'position': 'absolute',
  'top': '0',
  'bottom': '0',
  'right': '0',
  'left': '0',
  'z-index': -1,
  'background-image': intensityOverlay,
  'background-color': colorMix([surfaceColor, 0.9], 'transparent'),
  'backdrop-filter': 'blur(6px)',
  'transition': 'box-shadow 480ms ease-out',
  'pointer-events': 'none',
  'box-shadow': firstShadow,
})

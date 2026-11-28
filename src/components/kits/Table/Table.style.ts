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
import { componentName, type TableColumnKey } from './Table.prop'

/** 自动列的理想阅读宽度，以根字号为单位。 */
export const tableReadingWidthRem = { compact: 8, auto: 24, wide: 40 } as const
/** 按内容定宽的三种阅读档位。 */
export type TableColumnWidthPreset = keyof typeof tableReadingWidthRem

/** 表格唯一的公开样式配置。 */
export interface TableStyleConfig<ColumnKey extends TableColumnKey = TableColumnKey> {
  /** 缩小空间并保持单行。 */
  $compact?: boolean
  /** 统一单元格内边距。 */
  $cellPadding?: string
  /** 当前表格表头和首列的表面颜色，省略时使用主题承载面。 */
  $tableSurfaceColor?: string
  /** 未单独指定宽度的列使用此阅读档位，缺省为 auto。 */
  $defaultColumnWidth?: TableColumnWidthPreset
  /** 逐列指定 compact、auto、wide 阅读档位，或直接给出 CSS 宽度。 */
  $columnWidths?: Partial<Record<ColumnKey, Source<string | undefined>>>
  /** 逐列最小宽度，单位 CSS px。 */
  $columnMinWidths?: Partial<Record<ColumnKey, Source<number | undefined>>>
  /** 固定纵向表头。 */
  $stickyHeader?: boolean
  /** 固定横向首列。 */
  $stickyFirstColumn?: boolean
  /** 滚动宿主最大高度。 */
  $maxHeight?: string
  /** 正文格的实例样式，显式值覆盖自动布局贡献。 */
  $cellStyleConfig?: TableCellStyleConfig
  /** 表头格的实例样式，显式值覆盖自动布局贡献。 */
  $headerStyleConfig?: TableHeaderStyleConfig
  /** 完整列轨道。 */
  $tableColumns?: string
  /** 完整行轨道。 */
  $tableRows?: string
  /** 单元格空间。 */
  $tableCellPadding?: string
  /** 正文换行。 */
  $tableCellWhiteSpace?: string
  /** 正文字号。 */
  $tableCellFontSize?: string
  /** 表头定位方式。 */
  $headerPosition?: string
  /** 表头上边缘。 */
  $headerTop?: string
  /** 首列定位方式。 */
  $firstPosition?: string
  /** 首列左边缘。 */
  $firstLeft?: string
  /** 交叉格定位方式。 */
  $cornerPosition?: string
}

/** 根配置只影响统一密度和固定区域。 */
type TableRootStyleConfig = Omit<
  TableStyleConfig,
  '$defaultColumnWidth' | '$columnWidths' | '$columnMinWidths' | '$cellStyleConfig' | '$headerStyleConfig'
>

/** 表头与正文共有的布局和着色输入。 */
interface TableCellLayoutStyleConfig {
  /** 完整 Grid 列号。 */
  $column?: number
  /** 完整 Grid 行号。 */
  $row?: number
  /** 首选宽度。 */
  $width?: string
  /** 最小宽度。 */
  $minWidth?: number
  /** 业务强度。 */
  $intensity?: number | null
  /** 完整列号。 */
  $cellColumn?: number
  /** 完整行号。 */
  $cellRow?: number
  /** 首选宽度。 */
  $tableColumnWidth?: string
  /** 最小宽度。 */
  $tableColumnMinWidth?: string
  /** 着色强度。 */
  $tableCellIntensity?: number
  /** 单元格背景。 */
  $background?: string
}

/** 正文格的局部样式输入。 */
export interface TableCellStyleConfig extends TableCellLayoutStyleConfig {
  /** 字重。 */
  $weight?: string
  /** 定位方式。 */
  $bodyPosition?: string
  /** 左边缘。 */
  $bodyLeft?: string
  /** 层级。 */
  $bodyLayer?: string | number
  /** 正文底色。 */
  $bodyColor?: string
  /** 查询容器类型。 */
  $bodyContainer?: string
  /** 首列吸附时的阴影。 */
  $firstShadow?: string
}

/** 表头格的局部样式输入。 */
export interface TableHeaderStyleConfig extends TableCellLayoutStyleConfig {
  /** 定位方式。 */
  $effectiveHeaderPosition?: string
  /** 左边缘。 */
  $headerLeft?: string
  /** 层级。 */
  $headerLayer?: number
  /** 查询容器名称。 */
  $headerContainer?: string
  /** 表头吸附时的阴影。 */
  $headerShadow?: string
  /** 交叉格横向吸附时的阴影。 */
  $firstShadow?: string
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
/** 正文格选择器。 */
const bodyCell = address + ' > .Table-grid > .Table-body > .Table-row > .Table-cell'
/** 表头格选择器。 */
const headCell = address + ' > .Table-grid > .Table-header > .Table-header-cell'
/** 表头和首列蒙层的实例颜色来源。 */
const tableSurfaceColor = token(surfaceColorTheme, { name: 'table-surface-color', address })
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
export const tableColumnMinWidth = token('auto', { name: 'table-column-min-width', address })
/** 强度数值。 */
export const tableCellIntensity = token(0, { name: 'table-cell-intensity', address })
/** Grid 直接采用格子已有的无障碍绝对列号；显式单格覆盖仍优先。 */
const cellColumn = token('attr(aria-colindex type(<integer>), 1)', { name: 'table-cell-column', address: headCell + ',' + bodyCell })
/** 行公布一次绝对位置，正文格继承该行的轨道号。 */
const cellRow = token('attr(aria-rowindex type(<integer>), 1)', {
  name: 'table-cell-row',
  address: address + ' > .Table-grid > .Table-header, ' + address + ' > .Table-grid > .Table-body > .Table-row',
})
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
   * 将颜色写入当前表格实例的表面 Token 覆盖。
   */
  $tableSurfaceColor: value => tableSurfaceColor.set(value),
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
  $tableColumns: value => tableColumns.set(value),
  $tableRows: value => tableRows.set(value),
  $tableCellPadding: value => tableCellPadding.set(value),
  $tableCellWhiteSpace: value => tableCellWhiteSpace.set(value),
  $tableCellFontSize: value => tableCellFontSize.set(value),
  $headerPosition: value => headerPosition.set(value),
  $headerTop: value => headerTop.set(value),
  $firstPosition: value => firstPosition.set(value),
  $firstLeft: value => firstLeft.set(value),
  $cornerPosition: value => cornerPosition.set(value),
} satisfies StyleConfig<TableRootStyleConfig>

/** 表头与正文都在自己的元素上提交布局覆盖。 */
const tableCellLayoutStyleConfig = {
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
  $cellColumn: value => cellColumn.set(value),
  $cellRow: value => cellRow.set(value),
  $tableColumnWidth: value => tableColumnWidth.set(value),
  $tableColumnMinWidth: value => tableColumnMinWidth.set(value),
  $tableCellIntensity: value => tableCellIntensity.set(value),
  $background: value => background.set(value),
} satisfies StyleConfig<TableCellLayoutStyleConfig>

/** 正文样式在格子自身绑定，覆盖同址状态声明。 */
export const tableCellStyleConfig = {
  ...tableCellLayoutStyleConfig,
  $weight: value => weight.set(value),
  $bodyPosition: value => bodyPosition.set(value),
  $bodyLeft: value => bodyLeft.set(value),
  $bodyLayer: value => bodyLayer.set(value),
  $bodyColor: value => bodyColor.set(value),
  $bodyContainer: value => bodyContainer.set(value),
  $firstShadow: value => firstShadow.set(value),
} satisfies StyleConfig<TableCellStyleConfig>

/** 表头样式在表头自身绑定，固定状态仍由 CSS 处理。 */
export const tableHeaderStyleConfig = {
  ...tableCellLayoutStyleConfig,
  $effectiveHeaderPosition: value => effectiveHeaderPosition.set(value),
  $headerLeft: value => headerLeft.set(value),
  $headerLayer: value => headerLayer.set(value),
  $headerContainer: value => headerContainer.set(value),
  $headerShadow: value => headerShadow.set(value),
  $firstShadow: value => firstShadow.set(value),
} satisfies StyleConfig<TableHeaderStyleConfig>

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
  'justify-content': 'start',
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
  'overflow-wrap': 'anywhere',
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
const headerShadow = token('0 3px 5px rgb(0 0 0 / 0.2)', {
  name: 'table-header-shadow',
  address: headCell,
})
/** 横向首列吸附阴影。 */
const firstShadow = token('3px 0 5px rgb(0 0 0 / 0.2)', {
  name: 'table-first-shadow',
  address: headCell + ',' + bodyCell,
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
  'box-shadow': 'none',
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
  'background-color': colorMix([tableSurfaceColor, 0.9], 'transparent'),
  'backdrop-filter': 'blur(6px)',
  'transition': 'box-shadow 480ms ease-out',
  'pointer-events': 'none',
  'box-shadow': 'none',
})
rules([headCell, '&::after', whenStuck('table-sticky-header', 'top')], { 'box-shadow': headerShadow })
rules([headCell + ',' + bodyCell + '[aria-colindex="1"]', '&::before', whenStuck('table-sticky-first', 'left')], {
  'box-shadow': firstShadow,
})

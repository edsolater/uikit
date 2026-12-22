/**
 * Grid 的列结构与实例样式配置。
 *
 * 默认单列，窄屏回到单列；显式关闭响应布局时保持实例列模板。
 *
 * 每个实例只覆盖自己的 Token，嵌套网格保持独立默认值。
 */
import { componentName } from './Grid.prop'
import { contextDisplay, rules, token, stateCondition } from '@/style-system'
import type { StyleConfig } from '../../tools/styleConfig'

/** 网格的排列配置；省略字段沿用 Token 默认值。 */
export interface GridStyleConfig {
  /** 数字表示等宽列数，字符串表示完整列模板。 */
  $columns?: number | string
  /** 在父网格中跨越的列数。 */
  $columnSpan?: number
  /** 默认窄于 48rem 时回到单列，false 保持指定列模板。 */
  $responsive?: boolean
  $gap?: string
  /** 原生列、行间隙装饰，默认不绘制。 */
  $columnRule?: string
  $rowRule?: string
  /** 在父级弹性布局中占用剩余空间。 */
  $grow?: boolean
  /** 宽屏占用父级竖向 Flex 的剩余空间，并让列内容充分伸展。 */
  $fill?: boolean
}

/** 按配置提交本实例的排列差异，清空配置即撤销覆盖。 */
export const gridStyleConfig = {
  // 将列数转换为等宽模板，已给模板就原样使用
  $columns: value =>
    gridColumns.set(
      typeof value === 'number'
        ? 'repeat(' + value + ', minmax(0, 1fr))'
        : value,
    ),
  // 指定当前网格在父网格里跨几列
  $columnSpan: value => gridColumnSpan.set('span ' + value),
  // 关闭响应式布局时，直接引用当前网格的列模板
  $responsive: value => {
    if (!value) columns.set(gridColumns.toCSSString())
  },
  $gap: value => gridGap.set(value),
  // 在相邻列之间画分隔线
  $columnRule: value => gridColumnRule.set(value),
  // 在相邻行之间画分隔线
  $rowRule: value => gridRowRule.set(value),
  // 让网格占满父容器的剩余空间
  $grow: value => {
    if (value) flex.set('1')
  },
  $fill: value => {
    if (value) {
      fillFlex.set('1')
      alignment.set('stretch')
      minBlockSize.set('0')
      autoRows.set('minmax(0, 1fr)')
    }
  },
} satisfies StyleConfig<GridStyleConfig>

/** 实例列模板，供普通布局与固定布局共用。 */
export const gridColumns = token('repeat(1, minmax(0, 1fr))', {
  name: 'grid-columns',
})
const columns = token(gridColumns, {
  name: 'grid-template-columns',
  state: [[stateCondition('@media (width < 48rem)'), 'minmax(0, 1fr)']],
})
/** 当前网格作为父级子项的列跨度。 */
export const gridColumnSpan = token('auto', { name: 'grid-column' })
/** 子项之间的默认间距。 */
export const gridGap = token('1rem', { name: 'grid-gap' })
/** 列与行间隙各自的装饰材料。 */
export const gridColumnRule = token('none', { name: 'grid-column-rule' })
export const gridRowRule = token('none', { name: 'grid-row-rule' })
const narrow = stateCondition('@media (width < 48rem)')
const fillFlex = token('initial', { name: 'grid-fill-flex' })
const responsiveFlex = token(fillFlex, { name: 'grid-responsive-flex', state: [[narrow, 'initial']] })
const flex = token(responsiveFlex, { name: 'grid-flex' })
const alignment = token('start', { name: 'grid-alignment' })
const responsiveAlignment = token(alignment, { name: 'grid-responsive-alignment', state: [[narrow, 'start']] })
const minBlockSize = token('auto', { name: 'grid-min-block-size' })
const responsiveMinBlockSize = token(minBlockSize, { name: 'grid-responsive-min-block-size', state: [[narrow, 'auto']] })
const autoRows = token('auto', { name: 'grid-auto-rows' })
const responsiveAutoRows = token(autoRows, { name: 'grid-responsive-auto-rows', state: [[narrow, 'auto']] })

rules(`.${componentName}`, [
  [contextDisplay, 'block'],
  {
    // 允许内容撑宽，并让后代继续查询外层分配的空间。
    'container-type': 'normal',
    'display': 'grid',
    'grid-template-columns': columns,
    'grid-auto-rows': responsiveAutoRows,
    'grid-column': gridColumnSpan,
    'gap': gridGap,
    'column-rule': gridColumnRule,
    'row-rule': gridRowRule,
    'align-items': responsiveAlignment,
    'min-block-size': responsiveMinBlockSize,
    'min-width': '0',
    flex,
  },
])

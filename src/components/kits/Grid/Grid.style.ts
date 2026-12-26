/**
 * Grid 的列结构与实例样式配置。
 *
 * 默认单列，窄屏回到单列；显式关闭响应布局时保持实例列模板。
 *
 * 每个实例只覆盖自己的 Token，嵌套网格保持独立默认值。
 */
import { componentName } from './Grid.prop'
import { rules, size, contentLayout, contextDisplay, atom, token, stateCondition } from '@/style-system'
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
  // 宽屏时让网格占满剩余高度，各行均分高度并拉伸内容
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
const isNarrow = stateCondition('@media (width < 48rem)')
const columns = token(gridColumns, {
  name: 'grid-template-columns',
  state: { [isNarrow]: 'minmax(0, 1fr)' },
})
/** 当前网格作为父级子项的列跨度。 */
export const gridColumnSpan = token('auto', { name: 'grid-column' })
/** 子项之间的默认间距。 */
export const gridGap = token('1rem', { name: 'grid-gap' })
/** 列与行间隙各自的装饰材料。 */
export const gridColumnRule = token('none', { name: 'grid-column-rule' })
export const gridRowRule = token('none', { name: 'grid-row-rule' })
const fillFlex = token('initial', { name: 'grid-fill-flex' })
/** 窄屏取消填满剩余高度，显式的伸展配置仍优先。 */
const flex = token(fillFlex, { name: 'grid-flex', state: { [isNarrow]: 'initial' } })
const alignment = token('start', { name: 'grid-alignment' })
const minBlockSize = token('auto', { name: 'grid-min-block-size' })
const autoRows = token('auto', { name: 'grid-auto-rows' })

rules(`.${componentName}`, [
  contentLayout({
    display: 'grid',
    gridTemplateColumns: columns,
    gridAutoRows: atom(autoRows, { [isNarrow]: 'auto' }),
    alignItems: atom(alignment, { [isNarrow]: 'start' }),
    gap: gridGap,
    columnRule: gridColumnRule,
    rowRule: gridRowRule,
  }),
  // 竖排时两项都约束宽度，最后保留横向收缩能力。
  size({ minBlockSize: atom(minBlockSize, { [isNarrow]: 'auto' }), minWidth: '0' }),
  [contextDisplay, 'block'],
  {
    // 允许内容撑宽，并让后代继续查询外层分配的空间。
    'container-type': 'normal',
    'grid-column': gridColumnSpan,
    flex,
  },
])

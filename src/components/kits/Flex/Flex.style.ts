/**
 * 顺序内容流的排列样式。
 *
 * 保持实例指定间距，按自身方向与伸展状态安排空间。
 *
 * 分栏和子组件外观由各自主体负责。
 */
import { rules, size, contentLayout, baseSpace, contextDisplay, token } from '@/style-system'
import type { StyleConfig } from '../../tools/styleConfig'
import { componentName } from './Flex.prop'

/** Flex 的应用配置契约；省略字段沿用各 Token 自有默认。 */
export interface FlexStyleConfig {
  /** 默认或 auto 沿用组件间距；compact 使用基础间距，需要其他间距时直接传 CSS 值。 */
  $gap?: 'auto' | 'compact' | (string & {})
  /** 原生列、行间隙分隔线，默认不绘制。 */
  $columnRule?: string
  $rowRule?: string
  /** 容器自身宽度，省略时由父布局与内容决定。 */
  $width?: string
  /** 容器自身高度；固定阅读区域时可配合纵向滚动。 */
  $height?: string
  /** 超出自身高度的内容如何呈现，auto 保留完整内容并按需滚动。 */
  $overflowY?: 'visible' | 'auto' | 'scroll' | 'hidden' | 'clip'
  /** 默认横排换行并居中，必要时明确选择纵排。 */
  $direction?: 'row' | 'column'
  /** 启用横排快捷方式；同层具体方向优先。 */
  $row?: boolean
  /** 启用纵排快捷方式；同层多个快捷按输入出现顺序后者优先。 */
  $col?: boolean
  /** 设置子项在交叉轴上的对齐方向。 */
  $align?: 'start' | 'center' | 'end' | 'stretch'
  /** 主轴两端对齐，放不下时按行重新分配剩余空间。 */
  $justify?: 'space-between'
  /** 在父级弹性布局中占用剩余空间。 */
  $grow?: boolean
}

/** 实例只提交差异，默认横排和自然宽度仍由各 Token 唯一拥有。 */
export const flexStyleConfig = {
  // auto 沿用组件间距，compact 使用基础间距
  $gap: value => {
    if (value !== 'auto') flexGap.set(value === 'compact' ? baseSpace : value)
  },
  // 在相邻列之间画分隔线
  $columnRule: value => flexColumnRule.set(value),
  // 在相邻行之间画分隔线
  $rowRule: value => flexRowRule.set(value),
  $width: value => flexWidth.set(value),
  $height: value => flexHeight.set(value),
  // 设置内容超出高度时的显示方式
  $overflowY: value => flexOverflowY.set(value),
  // 纵排时设置方向、换行和交叉轴，横排沿用默认值
  $direction: value => {
    if (value === 'column') {
      direction.set('column')
      wrap.set('nowrap')
      defaultAlignment.set('normal')
    }
  },
  $row: { $direction: 'row' },
  $col: { $direction: 'column' },
  $align: value => alignment.set(value),
  $justify: value => justification.set(value),
  // 让当前项占满父容器的剩余空间
  $grow: value => {
    if (value) flex.set('1')
  },
} satisfies StyleConfig<FlexStyleConfig>

const direction = token('row', { name: 'flex-direction' })
const wrap = token('wrap', { name: 'flex-wrap' })
const defaultAlignment = token('center', { name: 'flex-default-alignment' })
const alignment = token(defaultAlignment, { name: 'flex-alignment' })
const justification = token('normal', { name: 'flex-justification' })
const flex = token('initial', { name: 'flex-flex' })
/** 子项的默认间距，实例配置只覆盖当前根的取值。 */
export const flexGap = token('1rem', { name: 'flex-gap' })
/** 列与行间隙各自的分隔材料。 */
export const flexColumnRule = token('none', { name: 'flex-column-rule' })
export const flexRowRule = token('none', { name: 'flex-row-rule' })
/** 容器的默认自然宽度，实例配置清空后恢复此值。 */
export const flexWidth = token('auto', { name: 'flex-width' })
/** 容器默认随内容自然增高。 */
export const flexHeight = token('auto', { name: 'flex-height' })
/** 默认完整呈现超出容器的内容，实例可选择内部滚动。 */
export const flexOverflowY = token('visible', { name: 'flex-overflow-y' })

rules(`.${componentName}`, [
  contentLayout({
    display: 'flex',
    flexDirection: direction,
    alignItems: alignment,
    justifyContent: justification,
    flexWrap: wrap,
    gap: flexGap,
    columnRule: flexColumnRule,
    rowRule: flexRowRule,
  }),
  size({ width: flexWidth, height: flexHeight, minWidth: '0' }),
  [contextDisplay, 'block'],
  {
    // 允许内容撑宽，并让后代继续查询外层分配的空间。
    'container-type': 'normal',
    'overflow-y': flexOverflowY,
    flex,
  },
])

/** 只排列容器中的内容，不改变容器自身在父布局里的对齐。 */
import type { JSSValuable } from '../../../content'
import type { Declarations } from '../../../rule'
import {
  $display, $flexDirection, $flexWrap, $gridTemplate, $gridTemplateColumns, $gridTemplateRows, $gridAutoRows,
  $placeItems, $alignItems, $placeContent, $alignContent, $justifyContent, $gap, $columnRule, $rowRule,
} from '../../../key-registry'

/** 选择排列模式后仍可分别指定两轴对齐方式。 */
export interface ContentLayoutOptions {
  /** 提供常用弹性布局，优先于单独设置的 display 和 flexDirection。 */
  mode?: 'center' | 'row' | 'column'
  /** 明确选择内容布局，也可随状态切换。单独设置时不改动主轴方向。 */
  display?: JSSValuable
  flexDirection?: JSSValuable
  flexWrap?: JSSValuable
  gridTemplate?: JSSValuable
  gridTemplateColumns?: JSSValuable
  gridTemplateRows?: JSSValuable
  gridAutoRows?: JSSValuable
  placeItems?: JSSValuable
  alignItems?: JSSValuable
  placeContent?: JSSValuable
  alignContent?: JSSValuable
  justifyContent?: JSSValuable
  gap?: JSSValuable
  columnRule?: JSSValuable
  rowRule?: JSSValuable
}

/**
 * 控制子项的排列、轨道、对齐、间距与间隙分隔线。内容到容器边缘的留白交给 space。
 * center 使用行内弹性布局，row 与 column 使用块级弹性布局。需要其他布局或动态方向时省略 mode。
 *
 * 默认排第 4 位。在 space 之后交代内部结构。排列方式决定组件用途时，可以提前写。
 * @param options - 排列、对齐、换行和子项间距，同时省略 mode 和 display 时保留已有的 display
 * @returns 作用于内容容器的声明
 * @example
 * rules('.Actions', contentLayout({ mode: 'row', gap: '8px', alignItems: 'center' })) // 子项横排、垂直居中，间隔 8px
 * rules('.Cards', contentLayout({ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' })) // 两列等宽网格
 */
export function contentLayout(options: ContentLayoutOptions = {}): Declarations {
  const { mode } = options
  const center = mode === 'center' ? 'center' : undefined
  return [
    [$display, center ? 'inline-flex' : mode ? 'flex' : options.display],
    [$flexDirection, center ? undefined : mode ?? options.flexDirection],
    [$flexWrap, options.flexWrap],
    [$gridTemplate, options.gridTemplate],
    [$gridTemplateColumns, options.gridTemplateColumns],
    [$gridTemplateRows, options.gridTemplateRows],
    [$gridAutoRows, options.gridAutoRows],
    [$placeItems, options.placeItems],
    [$alignItems, options.alignItems ?? center],
    [$placeContent, options.placeContent],
    [$alignContent, options.alignContent],
    [$justifyContent, options.justifyContent ?? center],
    [$gap, options.gap],
    [$columnRule, options.columnRule],
    [$rowRule, options.rowRule],
  ]
}

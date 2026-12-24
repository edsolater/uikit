import { stateCondition } from '../../state-condition'

/**
 * inFlowItem 表示由父布局管理间距的子项。absolute 和 fixed 插件公开脱流身份。
 * dialog 的自动外边距负责居中，popover 的
 * 外边距控制锚点距离，关闭过渡中也要保留。两者按身份排除，普通元素只在
 * 全屏期间退出父布局管理。用 :where 保持原有选择器权重。
 */
export const inFlowItem =
  ':not(:where(dialog, [popover], :fullscreen, [data-plugin~="absolute"], [data-plugin~="fixed"]))'

/** 当前组件由普通文档流管理间距。 */
export const isInFlowItem = stateCondition(inFlowItem)

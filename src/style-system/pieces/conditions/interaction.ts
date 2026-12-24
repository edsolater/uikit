/** 交互状态 Condition。 */
import { stateCondition } from '../../state-condition'

/** 获得焦点。 */
export const isFocused = stateCondition('&:focus')

/** 自身或后代获得焦点。 */
export const isFocusedWithin = stateCondition('&:focus-within')

/** 浏览器显示焦点提示。 */
export const isFocusVisible = stateCondition('&:focus-visible')

/** 原生或 UIKit 禁用。 */
export const isDisabled = stateCondition(
  '&:is(:disabled, [data-status~="disabled"])',
)

/** 未被原生或 UIKit 状态禁用。 */
export const isEnabled = stateCondition(
  '&:not(:disabled, [data-status~="disabled"])',
)

/** UIKit 状态集合中包含 loading。 */
export const isLoading = stateCondition('&[data-status~="loading"]')

/** 当前主体悬停，不隐式排除其他状态。 */
export const isHovered = stateCondition('&:hover')

/** 当前主体按下，不隐式排除其他状态。 */
export const isActive = stateCondition('&:active')

/**
 * Popover 采用 block 或 inline 翻向时仅匹配后代和伪元素。
 * 容器需设置 container-type: anchored；条件不能查询并修改该容器自身。
 * @example
 * // .PopoverContent 位于设置了 container-type: anchored 的容器内
 * rules(['.PopoverContent', isPopoverFlipped], { color: 'red' }) // 容器翻向时文字变红
 */
export const isPopoverFlipped = stateCondition(
  '@container anchored((fallback: flip-block) or (fallback: flip-inline))',
)

/**
 * 生成容器吸附到指定边缘时才生效的条件。
 * @param containerName - 启用 sticky 定位的容器名
 * @param edge - 检测哪一条边
 * @returns 供后代或伪元素使用的容器查询条件
 */
export const isStuck = (containerName: string, edge: 'top' | 'right' | 'bottom' | 'left') =>
  stateCondition(`@container ${containerName} scroll-state(stuck: ${edge})`)

/** focus 和 focusVisible 都匹配 :focus-visible。需要匹配所有焦点时用 isFocused。 */
export const interactionStateConditions = {
  focus: isFocusVisible,
  focusWithin: isFocusedWithin,
  focusVisible: isFocusVisible,
  hover: isHovered,
  active: isActive,
  disabled: isDisabled,
  enabled: isEnabled,
  loading: isLoading,
}

/**
 * Heading 的标题层级与结构查看样式。
 *
 * 按标题层级调整上下间距，定位框开启时隐藏文字像素并保留排版。
 *
 * 让界面板块具有清晰分隔，结构查看沿用同一内容和布局。
 */
import { componentName } from './Heading.prop'
import { baseBorderWidth, baseSpace, boundaryColorTheme, multiply, rules, token, stateCondition } from '@/style-system'
import { joinTokens } from '@/style-system/pieces/token-factory/list'

/** 板块标题的层级外边距。 */
export const headingSpaceBefore = token('4.5rem', {
  name: 'heading-space-before',
  state: [
    [stateCondition('&[data-level="2"]'), '3rem'],
    [stateCondition('&[data-level="3"]'), '2rem'],
    [stateCondition('&[data-level="4"]'), '1.5rem'],
  ],
})
/** 主标题后留白；与说明间距同用根字号基准。 */
export const headingSpaceAfter = token('2.25rem', {
  name: 'heading-space-after',
  state: [
    [stateCondition('&[data-level="2"]'), '1.5rem'],
    [stateCondition('&[data-level="3"]'), '1rem'],
    [stateCondition('&[data-level="4"]'), '0.75rem'],
  ],
})

/** 板块标题层级对应的整体字号。 */
export const headingTextSize = token('2em', {
  name: 'heading-region-size',
  state: [
    [stateCondition('&[data-level="2"]'), '1.5em'],
    [stateCondition('&[data-level="3"]'), '1.17em'],
    [stateCondition('&[data-level="4"]'), '1em'],
  ],
})

/** 板块标题与所属说明之间的间距。 */
export const headingGapToken = token(multiply(baseSpace, 0.5), { name: 'heading-gap' })

/** 板块底部分隔线不阻断首尾外边距折叠。 */
const headingDivider = token(boundaryColorTheme, {
  name: 'heading-divider-image',
  toCSSString: (color, resolve) => `linear-gradient(${resolve(color)}, ${resolve(color)})`,
})

// 这些 rem/px 变量由 Heading 拥有，供主标题和所属 Description 消费。
// 当前各级 after 不小于 gap，相邻外边距折叠后得到目标 gap。
rules('.HeadingRegion', {
  '--uikit-title-space-before': headingSpaceBefore,
  '--uikit-title-space-after': headingSpaceAfter,
  '--uikit-title-gap': headingGapToken,
  '--uikit-heading-divider-space': '0.5rem',
  'background-image': headingDivider,
  'background-position': 'bottom',
  'background-size': joinTokens(['100%', baseBorderWidth], 'in-sequence'),
  'background-repeat': 'no-repeat',
  'font-size': headingTextSize,
})
rules(`.${componentName}`, {
  'font-size': 'inherit',
  'margin-block-start': 'var(--uikit-title-space-before)',
  'margin-block-end': 'var(--uikit-title-space-after)',
  'padding-block-end': token('0', {
    name: 'heading-content-end-padding',
    state: [[stateCondition('&:last-child'), 'var(--uikit-heading-divider-space)']],
  }),
  'visibility': token('inherit', {
    name: 'heading-visibility',
    state: [[stateCondition('body:has(.StructureViewOverlay:popover-open) &'), 'hidden']],
  }),
})

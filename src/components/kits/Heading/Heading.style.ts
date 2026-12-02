/**
 * Heading 的标题层级与结构查看样式。
 *
 * 按标题层级调整上下间距，定位框开启时隐藏文字像素并保留排版。
 *
 * 让标题和说明一起承接板块标题的外部留白。
 */
import { componentName } from './Heading.prop'
import { rules, token, stateCondition } from '@/style-system'

/** 板块标题的层级外边距。 */
export const headingSpaceBefore = token('4.5rem', {
  name: 'heading-space-before',
  state: [
    [stateCondition('&[data-level="2"]'), '3rem'],
    [stateCondition('&[data-level="3"]'), '2rem'],
    [stateCondition('&[data-level="4"]'), '1.5rem'],
  ],
})
/** 标题单元之后的外部留白。 */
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

rules('.HeadingRegion', {
  'font-size': headingTextSize,
  'margin-block-start': headingSpaceBefore,
  'margin-block-end': headingSpaceAfter,
  'margin-trim': 'block',
})
rules(`.${componentName}`, {
  'font-size': 'inherit',
  'line-height': 1.1,
  'text-wrap': 'balance',
  'overflow-wrap': 'break-word',
  'text-box': 'trim-both cap alphabetic',
  'visibility': token('inherit', {
    name: 'heading-visibility',
    state: [[stateCondition('body:has(.StructureViewOverlay:popover-open) &'), 'hidden']],
  }),
})

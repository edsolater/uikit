/**
 * Heading 的标题层级与结构查看样式。
 *
 * 按标题层级调整字号，定位框开启时隐藏文字像素并保留排版。
 *
 * 让标题与说明保持为一个内容单元。
 */
import { componentName } from './Heading.prop'
import { contextDisplay, margin, rules, token, stateCondition, shrinkableText, shrinkableTextMinWidth } from '@/style-system'

/** 板块标题层级对应的整体字号。 */
export const headingTextSize = token('2em', {
  name: 'heading-region-size',
  state: [
    [stateCondition('&[data-level="2"]'), '1.5em'],
    [stateCondition('&[data-level="3"]'), '1.17em'],
    [stateCondition('&:is([data-level="4"], [data-level="5"], [data-level="6"])'), '1em'],
  ],
})

rules('.HeadingRegion', [
  // 上方分隔主题，下方靠近正文。
  margin('4.5rem 2.25rem', {
    state: {
      '&[data-level="2"]': '3rem 1.5rem',
      '&[data-level="3"]': '2rem 1rem',
      '&:is([data-level="4"], [data-level="5"], [data-level="6"])': '1.5rem 0.75rem',
    },
  }),
  {
    'display': 'block',
    'font-size': headingTextSize,
    'margin-trim': 'block',
    'min-width': shrinkableTextMinWidth,
  },
])
rules(`.${componentName}`, [
  shrinkableText,
  [contextDisplay, 'inline-block'],
  {
    'font-size': 'inherit',
    'line-height': 'normal',
    'visibility': token('inherit', {
      name: 'heading-visibility',
      state: [[stateCondition('body:has(.StructureViewOverlay:popover-open) &'), 'hidden']],
    }),
  },
])

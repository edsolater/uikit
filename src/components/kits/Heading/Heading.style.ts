/**
 * Heading 的标题层级与结构查看样式。
 *
 * 按标题层级调整字号，定位框开启时隐藏文字像素并保留排版。
 *
 * 让标题与说明保持为一个内容单元。
 */
import { componentName } from './Heading.prop'
import {
  rules,
  size,
  space,
  contentText,
  shrinkableText,
  stateCondition,
  atom,
  contextDisplay,
  token,
  shrinkableTextMinWidth,
} from '@/style-system'

const isLevel2 = stateCondition('&[data-level="2"]')
const isLevel3 = stateCondition('&[data-level="3"]')
const isLevel4To6 = stateCondition('&:is([data-level="4"], [data-level="5"], [data-level="6"])')
const isStructureViewOpen = stateCondition('body:has(.StructureViewOverlay:popover-open) &')

/** 板块标题层级对应的整体字号。 */
export const headingTextSize = token('2em', {
  name: 'heading-region-size',
  state: {
    [isLevel2]: '1.5em',
    [isLevel3]: '1.17em',
    [isLevel4To6]: '1em',
  },
})

rules('.HeadingRegion', [
  contentText({ fontSize: headingTextSize }),
  size({ minWidth: shrinkableTextMinWidth }),
  // 上方分隔主题，下方靠近正文。
  space({
    margin: atom('4.5rem 2.25rem', {
      [isLevel2]: '3rem 1.5rem',
      [isLevel3]: '2rem 1rem',
      [isLevel4To6]: '1.5rem 0.75rem',
    }),
  }),
  { 'display': 'block', 'margin-trim': 'block' },
])
rules(`.${componentName}`, [
  contentText({ fontSize: 'inherit', lineHeight: 'normal' }),
  shrinkableText,
  [contextDisplay, 'inline-block'],
  { visibility: atom('inherit', { [isStructureViewOpen]: 'hidden' }) },
])

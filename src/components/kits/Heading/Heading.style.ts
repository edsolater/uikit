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
  atom,
  contextDisplay,
  token,
  shrinkableTextMinWidth,
} from '@/style-system'

/** 标题单元的层级从 1 到 6，四级起共享字号与间距。 */
const headingLevel = token(1, { name: 'heading-level', address: '.HeadingRegion' })

/** 板块标题层级对应的整体字号。 */
export const headingTextSize = token('2em', {
  name: 'heading-region-size',
  state: {
    [headingLevel]: { 2: '1.5em', 3: '1.17em', '>=4': '1em' },
  },
})

rules('.HeadingRegion', [
  contentText({ fontSize: headingTextSize }),
  size({ minWidth: shrinkableTextMinWidth }),
  // 上方分隔主题，下方靠近正文。
  space({
    margin: headingLevel({ 2: '3rem 1.5rem', 3: '2rem 1rem', '>=4': '1.5rem 0.75rem' }, '4.5rem 2.25rem'),
  }),
  { 'display': 'block', 'margin-trim': 'block' },
])
rules(`.${componentName}`, [
  contentText({ fontSize: 'inherit', lineHeight: 'normal' }),
  shrinkableText,
  [contextDisplay, 'inline-block'],
  { visibility: atom('inherit', { structureViewOpen: 'hidden' }) },
])

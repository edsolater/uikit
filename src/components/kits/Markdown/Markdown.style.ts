/**
 * Markdown 自有阅读节点的排版。
 *
 * 恢复段落、列表与表格在 reset 后所需的间距和辨识边界。
 *
 * 样式仅作用于默认生成的部分，不接管 Heading、Link 或自定义组件。
 */
import { rules, size, space, boundary, contentText, atom, stateCondition, token } from '@/style-system'

/** Markdown 块内容之间的阅读间隔。 */
export const markdownBlockSpace = token('1em', { name: 'markdown-block-space' })

/** 段落和列表项都可在长词内断行。 */
const paragraphText = contentText({ overflowWrap: 'break-word', textWrap: 'pretty' })

rules('.Markdown', [size({ minInlineSize: 0 }), space({ margin: 1 })])
rules('.Markdown-paragraph', [space({ margin: markdownBlockSpace }), paragraphText])
rules('.Markdown-image', [size({ maxInlineSize: '100%', blockSize: 'auto' }), { display: 'block' }])
rules('.Markdown-list', space({ margin: markdownBlockSpace, padding: { inlineStart: '1.75em' } }))
rules('.Markdown-list-item', [space({ margin: '.25em' }), paragraphText])
rules('.Markdown-quote', [
  space({ margin: markdownBlockSpace, padding: { inlineStart: '1em' } }),
  boundary({ borderInlineStart: '3px solid currentColor' }),
])
rules('.Markdown-table', space({ margin: markdownBlockSpace }))
const isAlignedLeft = stateCondition('&[data-align="left"]')
const isAlignedCenter = stateCondition('&[data-align="center"]')
const isAlignedRight = stateCondition('&[data-align="right"]')

rules('.Markdown-cell', [
  space({ padding: 1 }),
  boundary({ border: '1px solid currentColor' }),
  contentText({
    textAlign: atom('start', {
      [isAlignedLeft]: 'left',
      [isAlignedCenter]: 'center',
      [isAlignedRight]: 'right',
    }),
  }),
])
rules('.Markdown-inline-code', contentText({ whiteSpace: 'break-spaces' }))
rules('.Markdown-code-block', [
  space({ padding: 1, margin: markdownBlockSpace }),
  boundary({ border: '1px solid currentColor' }),
  { 'overflow-x': 'auto', 'overscroll-behavior': 'contain' },
])
rules('.Markdown-separator', space({ margin: markdownBlockSpace }))

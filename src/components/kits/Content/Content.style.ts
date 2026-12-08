/**
 * 内容容器收齐四周边缘，保留相邻内容之间的阅读留白。
 */
import { baseSpace, rules, stateCondition, token } from '@/style-system'
import { componentName } from './Content.prop'

const content = `.${componentName}`

rules(content, {
  'display': 'flow-root',
  'margin-trim': 'block',
})

// 普通块级排版的 margin-trim 只裁块方向，行内两侧由直系子项对齐。
rules(`:is(#root, :root) ${content} > *`, { 'margin-inline': 0 })

/** 不同层级的板块标题在内容流里使用不同的上下留白。 */
const headingBlockMargin = token('4.5rem 2.25rem', {
  name: 'content-heading-block-margin',
  state: [
    [stateCondition('&[data-level="2"]'), '3rem 1.5rem'],
    [stateCondition('&[data-level="3"]'), '2rem 1rem'],
    [stateCondition('&:is([data-level="4"], [data-level="5"], [data-level="6"])'), '1.5rem 0.75rem'],
  ],
})

rules(`${content} > .HeadingRegion`, { 'margin-block': headingBlockMargin })
rules(`${content} > .Title + :is(.Text, p)`, { 'margin-block-start': baseSpace })

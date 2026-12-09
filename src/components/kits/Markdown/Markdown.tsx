/**
 * Markdown 是可按语法类型定制的 Markdown 阅读组件。
 *
 * 接收原文并将解析结果交给默认或调用方提供的渲染函数。
 *
 * 解析与显示保持分工，组件不强制独立正文或卡片语义。
 */
import { source, val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import {
  componentName,
  markdownPropDefinition,
  type MarkdownProps,
  type MarkdownController,
} from './Markdown.prop'
import { renderMarkdown } from './renderer'
import { parseMarkdown } from './parser'
import './Markdown.style'

/**
 * 渲染 children 中的 Markdown，renderers 的 content 接收已渲染子内容。
 * 原文与配置均持续更新；原生 HTML 默认显示为文本。
 *
 * @example
 * // 此自定义渲染器把原文的 H2 显式改为 H3。
 * <Markdown renderers={{ h2: ({ content }) => <Heading level={3}>{content}</Heading> }}>
 *   {'## 认识 **UIKit**'}
 * </Markdown>
 */
export const Markdown = kit<MarkdownProps, MarkdownController, typeof markdownPropDefinition>(
  {
    name: componentName,
    componentDescription: '阅读 Markdown 内容',
    propDefinition: markdownPropDefinition,
  },
  (props, { name }) => {
    const content = source(props.children, parseMarkdown)
    return (
      <Piv shadowProps={props} class={name}>
        {renderMarkdown(val(content), val(props.renderers))}
      </Piv>
    )
  },
)

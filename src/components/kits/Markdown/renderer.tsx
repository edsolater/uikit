/**
 * Markdown 语法节点的递归呈现。
 *
 * 将解析器节点转换为公开的 content 协议，并为未覆盖的类型提供原生语义。
 *
 * 解析器类型留在内部，默认呈现复用 UIKit 中契约适配的能力。
 */
import type { MarkdownNode } from './syntax-tree'
import type { JSX } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { Piv } from '../../Piv/Piv'
import { Title } from '../Heading/Heading'
import { Link } from '../Link/Link'
import type { MarkdownRendererInputs, MarkdownRenderers } from './Markdown.prop'

/** 默认呈现只拥有自己生成的节点，不覆盖 Heading、Link 或调用方组件的样式。 */
type NonHeadingKey = Exclude<keyof MarkdownRendererInputs, `h${number}`>
const defaultRenderers: { [K in NonHeadingKey]: (input: MarkdownRendererInputs[K]) => JSX.Element } = {
  // 渲染普通段落
  paragraph: ({ content }) => (
    <Piv as="p" class="Markdown-paragraph">
      {content}
    </Piv>
  ),
  strong: ({ content }) => <Piv as="strong">{content}</Piv>,
  emphasis: ({ content }) => <Piv as="em">{content}</Piv>,
  deletion: ({ content }) => <Piv as="del">{content}</Piv>,
  // 渲染引用块
  blockquote: ({ content }) => (
    <Piv as="blockquote" class="Markdown-quote">
      {content}
    </Piv>
  ),
  // 渲染链接，地址不可用时只显示文字
  link: ({ href, title, content }) =>
    href === undefined ? (
      content
    ) : (
      <Link href={href} htmlProps={{ title }}>
        {content}
      </Link>
    ),
  image: ({ src, alt, title }) => (
    <Piv as="img" class="Markdown-image" htmlProps={{ src, alt, title }} />
  ),
  // 按有序标记选择列表样式
  list: ({ ordered, start, content }) =>
    ordered ? (
      <Piv as="ol" class="Markdown-list" htmlProps={{ start }}>
        {content}
      </Piv>
    ) : (
      <Piv as="ul" class="Markdown-list">
        {content}
      </Piv>
    ),
  // 渲染列表项
  listItem: ({ content }) => (
    <Piv as="li" class="Markdown-list-item">
      {content}
    </Piv>
  ),
  // 显示任务勾选状态
  checkbox: ({ checked }) => (
    <Piv
      as="input"
      htmlProps={{
        'type': 'checkbox',
        checked,
        'disabled': true,
        'aria-label': checked ? '已完成' : '未完成',
      }}
    />
  ),
  // 渲染表格
  table: ({ content }) => (
    <Piv as="table" class="Markdown-table">
      {content}
    </Piv>
  ),
  tableRow: ({ content }) => <Piv as="tr">{content}</Piv>,
  // 按表头身份和对齐方式渲染单元格
  tableCell: ({ header, align, content }) =>
    header ? (
      <Piv
        as="th"
        class="Markdown-cell"
        style={declareTokenStyles({ 'markdown-align': align ?? undefined })}
        htmlProps={{ 'data-align': align, 'scope': 'col' }}
      >
        {content}
      </Piv>
    ) : (
      <Piv
        as="td"
        class="Markdown-cell"
        style={declareTokenStyles({ 'markdown-align': align ?? undefined })}
        htmlProps={{ 'data-align': align }}
      >
        {content}
      </Piv>
    ),
  // 渲染行内代码
  inlineCode: ({ content }) => (
    <Piv as="code" class="Markdown-inline-code">
      {content}
    </Piv>
  ),
  // 渲染代码块并保留语言标记
  codeBlock: ({ content, language }) => (
    <Piv as="pre" class="Markdown-code-block">
      <Piv as="code" htmlProps={{ 'data-language': language }}>
        {content}
      </Piv>
    </Piv>
  ),
  text: ({ content }) => content,
  html: ({ content }) => content,
  thematicBreak: () => <Piv as="hr" class="Markdown-separator" />,
  break: () => <Piv as="br" />,
}

/**
 * 将内容树递归转换为 JSX；自定义函数存在时完整保留其返回值。
 * 子内容先完成呈现，再作为 content 交给父节点。
 * @param nodes - 解析后的内容树
 * @param renderers - 按节点类型覆盖默认呈现
 * @returns 渲染后的文档内容
 * @example
 * renderMarkdown(nodes, renderers) // 按节点类型渲染整篇文档
 */
export function renderMarkdown(
  nodes: MarkdownNode[],
  renderers?: MarkdownRenderers,
): JSX.Element {
  /**
   * 选择当前类型的渲染函数，未声明时才使用默认呈现。
   * @param type - 节点类型
   * @param input - 传给渲染函数的内容
   * @returns 选中函数的渲染结果
   */
  function render<Key extends NonHeadingKey>(
    type: Key,
    input: MarkdownRendererInputs[Key],
  ): JSX.Element {
    return (renderers?.[type] ?? defaultRenderers[type])(input)
  }
  /**
   * 按列表的松紧规则呈现各项，保留任务勾选状态。
   * @param node - 列表节点
   * @returns 当前节点的渲染结果
   * @example
   * renderList(node) // 子节点沿用本篇文档的渲染器
   */
  function renderList(node: Extract<MarkdownNode, { type: 'list' }>): JSX.Element {
    return render('list', {
      ordered: node.ordered,
      start: node.start,
      content: node.items.map(
      // 传递列表项内容和任务状态
      item =>
        render('listItem', {
          content: renderNodes(item.children, !node.loose),
          task: item.task,
          checked: item.checked,
        }),
      ),
    })
  }

  /**
   * 按列对齐方式分别呈现表头与正文。
   * @param node - 表格节点
   * @returns 当前节点的渲染结果
   * @example
   * renderTable(node) // 子节点沿用本篇文档的渲染器
   */
  function renderTable(node: Extract<MarkdownNode, { type: 'table' }>): JSX.Element {
    /**
     * 呈现同一行的单元格，保留表头身份和每列对齐方式。
     * @param cells - 各格的内容
     * @param header - 是否为表头行
     * @returns 包含各列的表格行
     * @example
     * row(cells, true) // 渲染一行表头
     */
    const row = (cells: MarkdownNode[][], header: boolean) =>
      render('tableRow', {
        header,
        content: cells.map(
        // 将表头标记和列对齐方式交给单元格
        (cell, index) =>
          render('tableCell', {
            content: renderNodes(cell),
            header,
            align: node.align[index],
          }),
        ),
      })
    return render('table', {
      content: (
        <>
          <Piv as="thead">{row(node.header, true)}</Piv>
          <Piv as="tbody">
            {node.rows.map(cells => row(cells, false))}
          </Piv>
        </>
      ),
    })
  }

  /**
   * 呈现同一容器的内容，紧凑列表省略直接子段落的外壳。
   * @param items - 同一层级的节点
   * @param tight - 是否省略列表项中的段落外壳
   * @returns 当前容器的子内容
   * @example
   * renderNodes(items, tight) // 紧凑列表不额外包裹段落
   */
  function renderNodes(items: MarkdownNode[], tight = false): JSX.Element {
    return items.map(
    // 按块类型选择渲染方式
    node => {
      switch (node.type) {
        case 'heading': {
          // 层级来自原文的 # 数量，Markdown 语法树中的标题彼此并列。
          const content = renderNodes(node.children)
          const custom = renderers?.[`h${node.level}`]
          return custom ? custom({ content }) : <Title level={node.level}>{content}</Title>
        }
        case 'paragraph':
          return tight
            ? renderNodes(node.children)
            : render('paragraph', { content: renderNodes(node.children) })
        case 'strong':
        case 'emphasis':
        case 'deletion':
        case 'blockquote':
          return render(node.type, { content: renderNodes(node.children) })
        case 'text':
        case 'html':
        case 'inlineCode':
          return render(node.type, { content: node.content })
        case 'codeBlock':
          return render('codeBlock', {
            content: node.content,
            language: node.language,
          })
        case 'thematicBreak':
        case 'break':
          return render(node.type, {})
        case 'checkbox':
          return render('checkbox', { checked: node.checked })
        case 'link':
          return render('link', {
            href: markdownUrl(node.href, false),
            title: node.title,
            content: renderNodes(node.children),
          })
        case 'image':
          return render('image', {
            src: markdownUrl(node.src, true),
            title: node.title,
            alt: node.alt,
          })
        case 'list':
          return renderList(node)
        case 'table':
          return renderTable(node)
      }
    })
  }
  return renderNodes(nodes)
}

/**
 * 只交付阅读所需的相对地址与协议，避免 Markdown 链接执行脚本或嵌入文档。
 * @param value - 原始地址
 * @param image - 是否用作图片来源
 * @returns 可用地址，被拦截时为 undefined
 * @example
 * markdownUrl('/help', false) // '/help'
 */
function markdownUrl(value: string, image: boolean): string | undefined {
  const scheme = value
    .replace(/[\u0000-\u0020\u007f]/g, '')
    .match(/^([a-z][a-z\d+.-]*):/i)?.[1]
    ?.toLowerCase()
  return scheme === undefined ||
    (image ? ['http', 'https'] : ['http', 'https', 'mailto', 'tel']).includes(
      scheme,
    )
    ? value
    : undefined
}

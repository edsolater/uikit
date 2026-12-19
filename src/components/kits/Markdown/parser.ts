/**
 * Markdown 文档的块结构解析。
 *
 * 按行识别标题、段落、代码、引用、列表与表格，再解析其中的行内内容。
 *
 * 当前实现拥有明确的常用语法范围，不依赖外部解析器或完整 GFM 协议。
 */
import type {
  MarkdownListItem,
  MarkdownNode,
  MarkdownReferences,
} from './syntax-tree'
import { parseMarkdownInline, referenceKey, readMarkdownDestination } from './inline-parser'

/** 一行列表标记决定项目的缩进归属，而非只凭项目符号分组。 */
interface ListMarker {
  indent: number
  contentIndent: number
  ordered: boolean
  start?: number
  content: string
}

/**
 * 同步解析普通字符串并返回内容树数组，统一换行并收集顶层引用链接。
 * @param source - Markdown 原文
 * @returns 按文档顺序排列的内容节点
 * @example
 * parseMarkdown('# 标题') // 得到一个标题节点
 */
export function parseMarkdown(source: string): MarkdownNode[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const references: MarkdownReferences = new Map()
  let fence: string | undefined
  for (const line of lines) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (marker) {
      if (!fence) fence = marker
      else if (marker[0] === fence[0] && marker.length >= fence.length)
        fence = undefined
      continue
    }
    if (fence) continue
    const definition = readDefinition(line)
    if (definition) references.set(definition.key, definition.target)
  }
  return parseBlocks(lines, references)
}

/**
 * 将同一缩进作用域中的行转换为块内容；列表和引用递归进入自己的行范围。
 * @param lines - 同一缩进层级的文本行
 * @param references - 文档共用的链接定义
 * @returns 当前层级的块节点
 * @example
 * parseBlocks(['正文'], references) // 得到一个段落
 */
function parseBlocks(
  lines: string[],
  references: MarkdownReferences,
): MarkdownNode[] {
  const nodes: MarkdownNode[] = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (!line.trim() || readDefinition(line)) {
      index++
      continue
    }
    const block = readBlock(lines, index, references)
    nodes.push(block.node)
    index = block.next
  }
  return nodes
}

/**
 * 识别可用的引用定义，预收集和跳过定义行时使用相同条件。
 * @param line - 待判断的原文行
 * @returns 引用键与目标，普通正文无结果
 */
function readDefinition(line: string) {
  const match = /^ {0,3}\[([^\]]+)\]:\s*(.*)$/.exec(line)
  if (!match) return
  const target = readMarkdownDestination(match[2])
  if (target) return { key: referenceKey(match[1]), target }
}

type Block = { node: MarkdownNode; next: number }

/**
 * 按语法优先级读取一个块，只有普通正文可以和下一行组成下划线标题。
 * @param lines - 当前层级原文
 * @param index - 第一个非空正文行
 * @param references - 文档链接定义
 * @returns 当前节点和下一块的起始行下标
 * @example
 * readBlock(['---'], 0, new Map()).node.type // 'thematicBreak'
 */
function readBlock(lines: string[], index: number, references: MarkdownReferences): Block {
  const line = lines[index]
  const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
  if (fence || /^ {4}/.test(line)) return readCodeBlock(lines, index, fence)

  const heading = /^ {0,3}(#{1,6})(?:\s+|$)(.*)$/.exec(line)
  if (heading) {
    const level = heading[1].length as 1 | 2 | 3 | 4 | 5 | 6
    const children = parseMarkdownInline(heading[2].replace(/\s+#+\s*$/, ''), references)
    return { node: { type: 'heading', level, children }, next: index + 1 }
  }
  if (isSeparator(line)) return { node: { type: 'thematicBreak' }, next: index + 1 }
  if (/^ {0,3}>/.test(line)) {
    const content: string[] = []
    while (index < lines.length && /^ {0,3}>/.test(lines[index]))
      content.push(lines[index++].replace(/^ {0,3}> ?/, ''))
    return { node: { type: 'blockquote', children: parseBlocks(content, references) }, next: index }
  }
  const marker = readListMarker(line)
  if (marker && marker.indent <= 3) return readList(lines, index, marker, references)
  return readTable(lines, index, references) ?? readParagraph(lines, index, references)
}

/**
 * 从围栏或四空格缩进读取代码，未闭合围栏延续到文档末尾。
 * @param lines - 当前层级原文
 * @param index - 代码起始行
 * @param fence - 围栏匹配结果，缩进代码块传 null
 * @returns 代码节点和下一行下标
 * @example
 * readCodeBlock(['    x'], 0, null).next // 1
 */
function readCodeBlock(lines: string[], index: number, fence: RegExpExecArray | null): Block {
  const content: string[] = []
  if (fence) {
    const close = new RegExp('^ {0,3}' + fence[1][0] + '{' + fence[1].length + ',} *$')
    index++
    while (index < lines.length && !close.test(lines[index])) content.push(lines[index++])
    if (index < lines.length) index++
    const language = fence[2].trim().split(/\s+/)[0] || undefined
    return { node: { type: 'codeBlock', content: content.join('\n'), language }, next: index }
  }
  while (index < lines.length && (/^ {4}/.test(lines[index]) || !lines[index].trim()))
    content.push(lines[index++].slice(4))
  while (content.at(-1) === '') content.pop()
  return { node: { type: 'codeBlock', content: content.join('\n') }, next: index }
}

/**
 * 读取同一缩进和类型的列表。空行后还有同项正文或同组兄弟项时保留段落间距。
 * @param lines - 当前层级原文
 * @param index - 首项所在行
 * @param first - 首项标记，决定整组缩进、类型与起始序号
 * @param references - 文档链接定义
 * @returns 列表节点和首个不属于本组的行下标
 * @example
 * readList(['- 甲'], 0, readListMarker('- 甲')!, new Map()).next // 1
 */
function readList(lines: string[], index: number, first: ListMarker, references: MarkdownReferences): Block {
  const items: MarkdownListItem[] = []
  const { indent, ordered, start } = first
  let loose = false
  let item: ListMarker | undefined = first
  while (item && item.indent === indent && item.ordered === ordered) {
    const entry = readListContent(lines, index, item)
    items.push(parseListItem(entry.content, references))
    loose ||= entry.loose
    index = entry.next
    item = index < lines.length ? readListMarker(lines[index]) : undefined
  }
  return { node: { type: 'list', ordered, start, loose, items }, next: index }
}

/**
 * 收集一个列表项的续行。尾部空行仅在下一项仍属同一列表时影响松紧。
 * @param lines - 当前层级原文
 * @param index - 当前项目的首行下标
 * @param item - 列表标记及其内容缩进
 * @returns 去缩进的正文、下一行下标和是否需要段落间距
 * @example
 * readListContent(['- 甲', '', '- 乙'], 0, readListMarker('- 甲')!).loose // true
 */
function readListContent(lines: string[], index: number, item: ListMarker) {
  const content = [item.content]
  let loose = false
  let blank = false
  for (index++; index < lines.length; index++) {
    const line = lines[index]
    if (!line.trim()) {
      blank = true
      content.push('')
      continue
    }
    const sibling = readListMarker(line)
    if (sibling?.indent === item.indent) {
      loose ||= blank && sibling.ordered === item.ordered
      break
    }
    if (/^ */.exec(line)![0].length < item.contentIndent) break
    content.push(line.slice(item.contentIndent))
    loose ||= blank
    blank = false
  }
  while (content.at(-1) === '') content.pop()
  return { content, next: index, loose }
}

/**
 * 解析列表项，把任务框放进首段，首块不是段落时独立放在前面。
 * @param content - 已去掉列表标记和续行缩进的内容，任务项会原地去掉首行的复选框标记
 * @param references - 文档链接定义
 * @returns 子节点和对应的任务状态
 * @example
 * parseListItem(['[x] 完成'], new Map()).checked // true
 */
function parseListItem(content: string[], references: MarkdownReferences): MarkdownListItem {
  const task = /^\[([ xX])\](?:\s+|$)/.exec(content[0])
  if (task) content[0] = content[0].slice(task[0].length)
  const children = parseBlocks(content, references)
  const checked = task ? task[1].toLowerCase() === 'x' : undefined
  if (checked !== undefined) {
    const checkbox: MarkdownNode = { type: 'checkbox', checked }
    if (children[0]?.type === 'paragraph') children[0].children.unshift(checkbox)
    else children.unshift(checkbox)
  }
  return { children, task: !!task, checked }
}

/**
 * 仅当表头与对齐行列数一致时读取表格，数据行按表头列数补齐或截断。
 * @param lines - 当前层级原文
 * @param index - 候选表头
 * @param references - 文档链接定义
 * @returns 表格及下一行下标，不成表时无结果
 * @example
 * readTable(['甲|乙', '---|---'], 0, new Map())?.next // 2
 */
function readTable(lines: string[], index: number, references: MarkdownReferences): Block | undefined {
  if (!lines[index].includes('|')) return
  const align = readTableAlignment(lines[index + 1])
  if (!align) return
  const columns = splitTableRow(lines[index])
  if (columns.length !== align.length) return
  const header = columns.map(cell => parseMarkdownInline(cell, references))
  const rows: MarkdownNode[][][] = []
  index += 2
  while (index < lines.length && lines[index].includes('|')) {
    const cells = splitTableRow(lines[index++])
    rows.push(align.map((_, column) => parseMarkdownInline(cells[column] ?? '', references)))
  }
  return { node: { type: 'table', align, header, rows }, next: index }
}

/**
 * 区分下划线标题和普通段落，遇到新的块或表头时停止。
 * @param lines - 当前层级原文
 * @param index - 正文起始行
 * @param references - 文档链接定义
 * @returns 标题或段落及下一行下标
 * @example
 * readParagraph(['甲', '==='], 0, new Map()).node.type // 'heading'
 */
function readParagraph(lines: string[], index: number, references: MarkdownReferences): Block {
  const line = lines[index]
  if (/^ {0,3}(?:=+|-+)\s*$/.test(lines[index + 1] ?? '')) {
    const level = lines[index + 1].trim()[0] === '=' ? 1 : 2
    const children = parseMarkdownInline(line.trim(), references)
    return { node: { type: 'heading', level, children }, next: index + 2 }
  }
  const start = index++
  while (index < lines.length && lines[index].trim() && !startsBlock(lines[index]) && !readTableAlignment(lines[index + 1]))
    index++
  const children = parseMarkdownInline(lines.slice(start, index).join('\n'), references)
  return { node: { type: 'paragraph', children }, next: index }
}

/**
 * 读取列表项的内容起点，让后续缩进行仍属于当前项。
 * @param line - 待识别的原文行
 * @returns 列表标记和内容起点，无标记时无结果
 * @example
 * readListMarker('- 牛奶') // 识别无序列表标记和正文起点
 */
function readListMarker(line: string): ListMarker | undefined {
  const match = /^( *)([-+*]|\d{1,9}[.)])( +)(.*)$/.exec(line)
  if (!match) return undefined
  const ordered = /^\d/.test(match[2])
  return {
    indent: match[1].length,
    contentIndent: match[1].length + match[2].length + match[3].length,
    ordered,
    start: ordered ? parseInt(match[2], 10) : undefined,
    content: match[4],
  }
}

/**
 * 判断一行是否开始新的独立块，用于结束普通段落。
 * @param line - 下一行文字
 * @returns 是否需要另起一个块
 */
function startsBlock(line: string): boolean {
  return (
    /^ {0,3}(?:#{1,6}(?:\s|$)|`{3,}|~{3,}|>|\[[^\]]+\]:)/.test(line) ||
    isSeparator(line) ||
    !!readListMarker(line)
  )
}

/**
 * 判断一行文本能否画成分隔线。
 * @param line - 待解析的整行文本
 * @returns 至少三个同样的星号、短横线或下划线时为 true，标记之间可留空格
 */
function isSeparator(line: string): boolean {
  return /^ {0,3}(?:(?:\* *){3,}|(?:- *){3,}|(?:_ *){3,})$/.test(line)
}

/**
 * 拆分表格单元格；转义竖线和成对反引号里的竖线属于内容。
 * @param line - 表格原文行
 * @returns 拆开的单元格内容
 * @example
 * splitTableRow('甲|乙') // 拆为两格
 */
function splitTableRow(line: string): string[] {
  const cells: string[] = []
  let cell = '',
    code = 0
  const source = line.trim()
  for (
    let index = source.startsWith('|') ? 1 : 0;
    index < source.length;
    index++
  ) {
    const char = source[index]
    if (char === '\\' && index + 1 < source.length) {
      cell += char + source[++index]
      continue
    }
    if (char === '`') {
      const ticks = /^`+/.exec(source.slice(index))![0].length
      if (!code) code = ticks
      else if (code === ticks) code = 0
      cell += '`'.repeat(ticks)
      index += ticks - 1
    } else if (char === '|' && !code) {
      cells.push(cell.trim())
      cell = ''
    } else cell += char
  }
  if (cell || !source.endsWith('|')) cells.push(cell.trim())
  return cells
}

/**
 * 识别表格分隔行并取得每列的对齐方式，非分隔行不消费。
 * @param line - 可能含对齐标记的行
 * @returns 各列对齐方式，普通行无结果
 * @example
 * readTableAlignment(':---:') // ['center']
 */
function readTableAlignment(
  line?: string,
): Array<'left' | 'center' | 'right' | null> | undefined {
  if (!line) return undefined
  const cells = splitTableRow(line)
  if (!cells.length || !cells.every(cell => /^:?-{3,}:?$/.test(cell)))
    return undefined
  return cells.map(
  // 根据分隔行两端的冒号确定列对齐方式
  cell =>
    cell.startsWith(':') && cell.endsWith(':')
      ? 'center'
      : cell.endsWith(':')
        ? 'right'
        : cell.startsWith(':')
          ? 'left'
          : null,
  )
}

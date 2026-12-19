/**
 * Markdown 行内语法解析。
 *
 * 识别代码、强调、链接、图片、换行和转义，返回自有内容节点。
 *
 * 未闭合的语法保留文字，代码内容不参与实体或强调解释。
 */
import type { MarkdownNode, MarkdownReferences } from './syntax-tree'

/** 当前支持的常用命名实体；未知名称保留原文。 */
const namedEntities = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', '\u00a0'],
])

/**
 * 解码带分号的数字实体和六种常用命名实体，只解码一轮。
 * 非法 Unicode 数值保留原文。
 * @param text - 含字符实体的原文
 * @returns 解码一轮后的文字
 * @example
 * decodeMarkdownText('A &amp; B') // 'A & B'
 */
export function decodeMarkdownText(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,
  // 解码命名实体和数字实体
  (raw, entity: string) => {
    if (!entity.startsWith('#')) return namedEntities.get(entity) ?? raw
    const code = /^#x/i.test(entity)
      ? parseInt(entity.slice(2), 16)
      : Number(entity.slice(1))
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
      ? String.fromCodePoint(code)
      : raw
  })
}

/**
 * 去掉地址中的 Markdown 标点转义，再解码实体；不处理代码文本。
 * @param text - 链接或图片的目标文本
 * @returns 去掉转义并解码后的地址
 */
export function decodeMarkdownDestination(text: string): string {
  return decodeMarkdownText(
    text.replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\]\\^_`{|}~])/g, '$1'),
  )
}

/**
 * 识别一段行内内容，引用目标由所属文档提供；链接内部不再创建链接。
 * @param source - 段落原文
 * @param references - 文档里的引用定义
 * @param inLink - 是否已经在链接内
 * @returns 按原文顺序排列的行内节点
 * @example
 * parseMarkdownInline('**重要**', references) // 生成加粗节点
 */
export function parseMarkdownInline(
  source: string,
  references: MarkdownReferences,
  inLink = false,
): MarkdownNode[] {
  const nodes: MarkdownNode[] = []
  let index = 0
  let start = 0
  while (index < source.length) {
    const rest = source.slice(index)
    const ticks = /^`+/.exec(rest)?.[0]
    const match = ticks
      ? readInlineCode(rest, ticks.length)
      : readInline(rest, source[index - 1] ?? '', references, inLink)
    if (!match) {
      // 未闭合的反引号整串属于普通文字，不能从串内重新匹配。
      index += ticks?.length ?? 1
      continue
    }
    if (index > start) nodes.push({ type: 'text', content: decodeMarkdownText(source.slice(start, index)) })
    nodes.push(match.node)
    index += match.length
    start = index
  }
  if (start < source.length) nodes.push({ type: 'text', content: decodeMarkdownText(source.slice(start)) })
  return nodes
}

type InlineMatch = { node: MarkdownNode; length: number }

/**
 * 按优先级识别代码以外的行内语法。无法识别时由外层保留原文。
 * @param rest - 从当前字符开始的原文
 * @param previous - 前一个字符，用于排除单词内部的下划线
 * @param references - 文档链接定义
 * @param inLink - 是否正在读取链接标签
 * @returns 命中的节点和占用的字符数
 * @example
 * readInline('<br>', '', new Map(), false)?.node.type // 'html'
 */
function readInline(rest: string, previous: string, references: MarkdownReferences, inLink: boolean): InlineMatch | undefined {
  const escape = /^\\([!"#$%&'()*+,\-./:;<=>?@[\]\\^_`{|}~])/.exec(rest)
  if (escape) return { node: { type: 'text', content: escape[1] }, length: escape[0].length }
  const hardBreak = /^(?: {2,}|\\)\n/.exec(rest)
  if (hardBreak) return { node: { type: 'break' }, length: hardBreak[0].length }
  const image = rest.startsWith('![')
  if (image || (!inLink && rest.startsWith('['))) return readLink(rest, image, references)
  const auto = !inLink && /^(?:<(https?:\/\/[^\s<>]+|mailto:[^\s<>]+)>|(https?:\/\/[^\s<>]+))/.exec(rest)
  if (auto) {
    const href = auto[1] ?? auto[2].replace(/[.,!?;:]+$/, '')
    return {
      node: { type: 'link', href, children: [{ type: 'text', content: href.replace(/^mailto:/, '') }] },
      length: auto[1] ? auto[0].length : href.length,
    }
  }
  const html = /^<!--[\s\S]*?-->|^<\/?[a-z][^>]*>/i.exec(rest)
  if (html) return { node: { type: 'html', content: html[0] }, length: html[0].length }
  const delimiter = /^(\*{1,3}|_{1,3}|~~)/.exec(rest)?.[0]
  if (!delimiter || (delimiter[0] === '_' && /[\p{L}\p{N}]/u.test(previous))) return
  return readEmphasis(rest, delimiter, references, inLink)
}

/**
 * 读取同长度反引号之间的代码，换行转为空格，纯空格内容保持原样。
 * @param rest - 从起始反引号开始的原文
 * @param ticks - 起始反引号数量
 * @returns 代码节点和消耗长度，未闭合时无结果
 */
function readInlineCode(rest: string, ticks: number): InlineMatch | undefined {
  const end = findCodeEnd(rest, ticks, ticks)
  if (end < 0) return
  let content = rest.slice(ticks, end).replace(/\n/g, ' ')
  if (/^ .* $/.test(content) && /[^ ]/.test(content)) content = content.slice(1, -1)
  return { node: { type: 'inlineCode', content }, length: end + ticks }
}

export function referenceKey(label: string) {
  return label.trim().replace(/\s+/g, ' ').toLowerCase()
}

/**
 * 解析图片或链接。显式目标无效时保留文字，不回退到同名引用。
 * @param rest - 从图片或链接标记开始的原文
 * @param image - 是否带图片前缀
 * @param references - 文档链接定义
 * @returns 图片或链接节点及消耗长度，标签未闭合或目标无效时无结果
 * @example
 * readLink('[甲](/a)', false, new Map())?.node.type // 'link'
 */
function readLink(rest: string, image: boolean, references: MarkdownReferences): InlineMatch | undefined {
  const start = image ? 2 : 1
  const close = findBracketEnd(rest, start, '[', ']')
  if (close < 0) return
  const label = rest.slice(start, close)
  let length = close + 1
  let target
  if (rest[length] === '(') {
    const end = findBracketEnd(rest, length + 1, '(', ')')
    if (end < 0) return
    target = readMarkdownDestination(rest.slice(length + 1, end))
    length = end + 1
  } else {
    const reference = /^\[([^\]]*)\]/.exec(rest.slice(length))
    target = references.get(referenceKey(reference?.[1] || label))
    if (reference) length += reference[0].length
  }
  if (!target) return
  const children = parseMarkdownInline(label, references, true)
  const node: MarkdownNode = image
    ? { type: 'image', src: target.href, title: target.title, alt: markdownInlineText(children) }
    : { type: 'link', ...target, children }
  return { node, length }
}

/**
 * 解析强调、加粗和删除线，三重标记在加粗内嵌套强调。
 * @param rest - 从标记开始的原文
 * @param delimiter - 起始标记
 * @param references - 文档链接定义
 * @param inLink - 子内容是否仍处在链接内
 * @returns 成对标记产生的节点和长度，无有效闭合时无结果
 * @example
 * readEmphasis('**甲**', '**', new Map(), false)?.node.type // 'strong'
 */
function readEmphasis(rest: string, delimiter: string, references: MarkdownReferences, inLink: boolean): InlineMatch | undefined {
  const size = delimiter.length
  if (/^\s/.test(rest.slice(size))) return
  const close = findEmphasisEnd(rest, size, delimiter)
  if (close < 0) return
  let children = parseMarkdownInline(rest.slice(size, close), references, inLink)
  if (size === 3) children = [{ type: 'emphasis', children }]
  const type = delimiter === '~~' ? 'deletion' : size >= 2 ? 'strong' : 'emphasis'
  return { node: { type, children }, length: close + size }
}

/**
 * 找到相同长度的反引号闭合串，较长或较短的串属于代码正文。
 * @param source - 行内原文
 * @param start - 查找起点
 * @param length - 起始反引号数量
 * @returns 闭合串的位置，没找到时为 -1
 */
function findCodeEnd(source: string, start: number, length: number): number {
  const pattern = /`+/g
  pattern.lastIndex = start
  let match: RegExpExecArray | null
  while ((match = pattern.exec(source)))
    if (match[0].length === length) return match.index
  return -1
}

/**
 * 跳过已闭合的代码片段，避免把其中的括号或强调标记当成外层语法。
 * @param source - 正在扫描的原文
 * @param index - 起始反引号下标
 * @returns 闭合串末字符下标，未闭合时留在原位
 */
function skipInlineCode(source: string, index: number) {
  const ticks = /^`+/.exec(source.slice(index))![0].length
  const end = findCodeEnd(source, index + ticks, ticks)
  return end < 0 ? index : end + ticks - 1
}

/**
 * 跳过链接目标里的引号内容，转义引号不结束标题。
 * @param source - 含链接目标的原文
 * @param index - 标题开引号下标
 * @returns 闭引号下标，未闭合时到达原文末尾
 */
function skipQuotedTitle(source: string, index: number) {
  const quote = source[index]
  for (index++; index < source.length; index++) {
    if (source[index] === quote) return index
    if (source[index] === '\\') index++
  }
  return source.length
}

/**
 * 找到成对括号的结束位置，跳过标签内代码、转义及带引号的链接标题。
 * @param source - 行内原文
 * @param start - 扫描起点
 * @param open - 左括号
 * @param close - 右括号
 * @returns 配对的闭括号位置，没找到时为 -1
 * @example
 * findBracketEnd('[甲]', 1, '[', ']') // 2
 */
function findBracketEnd(
  source: string,
  start: number,
  open: string,
  close: string,
): number {
  let depth = 1
  for (let index = start; index < source.length; index++) {
    const char = source[index]
    if (char === '\\') {
      index++
      continue
    }
    if (open === '[' && char === '`') {
      index = skipInlineCode(source, index)
      continue
    }
    if (open === '(' && (char === '"' || char === "'")) {
      index = skipQuotedTitle(source, index)
      continue
    }
    if (char === open) depth++
    if (char === close && --depth === 0) return index
  }
  return -1
}

/**
 * 将括号内或引用定义中的目标解析为地址与可选引号标题。
 * 空地址合法；未闭合的标题不解释为有效链接。
 * @param source - 括号内的内容或引用目标
 * @returns 地址和可选标题，格式不符时为 undefined
 * @example
 * readMarkdownDestination('/help')?.href // '/help'
 */
export function readMarkdownDestination(
  source: string,
): { href: string; title?: string } | undefined {
  const match =
    /^\s*(?:<([^<>\n]*)>|((?:\\.|[^\s])+?))?(?:\s+["']([\s\S]*)["'])?\s*$/.exec(
      source,
    )
  if (!match) return undefined
  return {
    href: decodeMarkdownDestination(match[1] ?? match[2] ?? ''),
    title:
      match[3] === undefined ? undefined : decodeMarkdownDestination(match[3]),
  }
}

/**
 * 识别强调闭合串，跳过代码和转义；未闭合时由调用方保留原文。
 * @param source - 行内原文
 * @param start - 查找起点
 * @param delimiter - 要配对的强调标记
 * @returns 闭合标记的位置，没找到时为 -1
 * @example
 * findEmphasisEnd('*甲*', 1, '*') // 2
 */
function findEmphasisEnd(
  source: string,
  start: number,
  delimiter: string,
): number {
  for (let index = start; index < source.length; index++) {
    if (source[index] === '\\') {
      index++
      continue
    }
    if (source[index] === '`') {
      index = skipInlineCode(source, index)
      continue
    }
    if (!source.startsWith(delimiter, index)) continue
    const run = new RegExp(
      `^${delimiter[0] === '*' ? '\\*' : delimiter[0]}+`,
    ).exec(source.slice(index))![0].length
    if (
      /\s/.test(source[index - 1]) ||
      (delimiter.length === 1 && run % 2 === 0)
    ) {
      index += run - 1
      continue
    }
    return index + Math.max(0, run - delimiter.length)
  }
  return -1
}

/**
 * 从行内节点取得图片替代文字，去掉强调与链接外壳。
 * @param nodes - 构成替代文字的行内节点
 * @returns 去掉格式后的文字
 * @example
 * markdownInlineText([]) // ''
 */
function markdownInlineText(nodes: MarkdownNode[]): string {
  return nodes
    .map(
    // 递归提取行内节点的纯文本
    node =>
      'children' in node
        ? markdownInlineText(node.children)
        : 'content' in node
          ? node.content
          : node.type === 'break'
            ? '\n'
            : node.type === 'image'
              ? node.alt
              : '',
    )
    .join('')
}

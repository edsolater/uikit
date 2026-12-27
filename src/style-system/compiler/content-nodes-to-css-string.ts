/**
 * 有序 JSS 内容节点的 CSS 输出器。
 *
 * 解析已完成的内容并按节点顺序交付 CSS 文本。
 *
 * 让输出保持编译位置与层级，不重新安排内容行为。
 */
import {
  assert,
  isObjectLike,
  isString,
  isNumber,
  isFunction,
} from '@edsolater/fnkit'
import { hasJSSContentOutput, isJSSContent } from '../content'
import { propertyName } from '../key'
import type { JSSContentNode, ContentCompilationRecord } from './contracts'

/**
 * 读取已编译的内容链；编译阶段留下的替代结果在这里生效。
 * @param input - 原始值或表达式
 * @param compiledContents - 表达式对应的编译记录
 * @param reading - 正在读取的对象，用于识别循环
 * @param declaration - 当前输入是否属于声明本身或其替代链
 * @returns 最终 CSS 文本，无内容时为 undefined
 * @example
 * contentToCSSString(12, compiledContents) // '12'
 */
export function contentToCSSString(
  input: unknown,
  compiledContents: WeakMap<object, ContentCompilationRecord>,
  reading = new Set<object>(),
  declaration = true,
): string | undefined {
  if (input === undefined || (declaration && input === 'omit')) return undefined
  if (isString(input) || isNumber(input)) return String(input)
  assert(isObjectLike(input), '无效的 CSS 内容。')
  assert(!reading.has(input), 'CSS 内容存在循环引用，无法生成 CSS。')
  reading.add(input)
  try {
    const compiled = compiledContents.get(input)
    if (compiled && compiled.content !== input) {
      return contentToCSSString(compiled.content, compiledContents, reading, declaration)
    }
    assert(
      !isFunction(input) || isJSSContent(input),
      'CSS 生产函数尚未编译，请通过 dependencies 声明依赖。',
    )
    if (!hasJSSContentOutput(input)) return undefined
    const output = input.toCSSString(child =>
      contentToCSSString(child, compiledContents, reading, false),
    )
    assert(
      output === undefined || isString(output),
      'CSS 内容的 toCSSString 必须返回字符串或 undefined。',
    )
    return output
  } finally {
    reading.delete(input)
  }
}

/**
 * 提交准备读取声明时保留其输出，避免生成样式表时再次执行格式化。
 * @param node - 本次提交的声明，读取后用输出替换其内容
 * @returns 声明值的 CSS 文本，无输出时为 undefined
 */
export function materializeDeclaration(node: JSSContentNode): string | undefined {
  const css = contentToCSSString(node.content, node.compiledContents)
  node.content = css
  return css
}

/**
 * 按节点地址输出 CSS 内容；同址组合已在编译队列完成。
 * @param contentNodes - 按输出顺序排列的内容节点
 * @returns 可写入样式表的 CSS 文本
 * @example
 * contentNodesToCSSString(contentNodes) // 按地址组合样式文本
 */
export function contentNodesToCSSString(
  contentNodes: JSSContentNode[],
): string {
  let openHeaders: string[] = []
  const lines: string[] = []
  for (const node of contentNodes) {
    const content = contentToCSSString(node.content, node.compiledContents)
    if (content === undefined) continue
    const nextHeaders = node.conditionPath
      .map(condition => condition.header)
      .filter(header => header !== undefined)
    assert(
      nextHeaders.every(isString),
      'CSS Condition 的 header 必须是字符串。',
    )
    let sharedDepth = 0
    while (
      sharedDepth < openHeaders.length &&
      sharedDepth < nextHeaders.length &&
      openHeaders[sharedDepth] === nextHeaders[sharedDepth]
    )
      sharedDepth++
    for (let index = openHeaders.length; index > sharedDepth; index--)
      lines.push('}')
    for (const header of nextHeaders.slice(sharedDepth))
      lines.push(`${header} {`)
    lines.push(
      node.key === undefined
        ? content
        : `${propertyName(node.key)}: ${content};`,
    )
    openHeaders = nextHeaders
  }
  for (let index = openHeaders.length; index > 0; index--) lines.push('}')
  return lines.join('\n')
}

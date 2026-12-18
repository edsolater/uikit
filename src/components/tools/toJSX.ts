/**
 * JSX 子内容的归一入口。
 *
 * 保留渲染器内容，将 bigint、symbol 转成文本。
 *
 * Dode 统一消费 children，独立消费边界可显式调用 toJSX。
 */
import { val, type JSX, type JSXElement, type Source } from '@/foundation'

/** 渲染器的既有内容，以及 UIKit 会在插入前转成文本的两个标量。 */
export type JSXable = JSXElement | bigint | symbol

/**
 * Dode 在 children 的消费位置传入已读取的整体值。
 * bigint 和 symbol 显示为文本，已有 JSX 内容保持原样。
 * @param value - 已取值的子内容
 * @returns 可直接渲染的内容
 */
export function normalizeJSXValue(value: JSXable): JSXElement {
  return typeof value === 'bigint' || typeof value === 'symbol'
    ? String(value)
    : value
}

/**
 * 递归读取数组里的子节点。没有变化就沿用原数组。
 * @param value - 子树中的节点或动态来源
 * @returns 递归读取数组项后的子内容，非数组原样返回
 * @example
 * normalizeJSXChildren(['正文', [1]]) // 内容无需转换，沿用原数组
 */
export function normalizeJSXChildren(value: JSXElement): JSXElement {
  if (!Array.isArray(value)) return value

  let normalizedChildren: JSXElement[] | undefined
  for (const [index, child] of value.entries()) {
    const normalized = normalizeJSXChildren(normalizeJSXValue(val(child)))
    if (Object.is(child, normalized)) continue
    normalizedChildren ??= value.slice()
    normalizedChildren[index] = normalized
  }
  return normalizedChildren ?? value
}

/**
 * 读取内容并转成 JSX。传给 Piv 的 children 会自动转换。
 * @param source - 要显示的内容，可直接传 Source
 * @returns 可渲染的内容，缺值时为空字符串
 * @example
 * const text = toJSX(12n) // '12'
 */
export function toJSX(source: Source<JSXable>): JSX.Element {
  return normalizeJSXChildren(normalizeJSXValue(val(source))) ?? ''
}

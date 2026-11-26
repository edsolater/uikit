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
 * bigint 和 symbol 显示为文本，已有节点、数组及空值原样传给渲染器。
 */
export function normalizeJSXValue(value: JSXable): JSXElement {
  return typeof value === 'bigint' || typeof value === 'symbol'
    ? String(value)
    : value
}

/**
 * 将内容来源转换成 JSX，缺值时返回空字符串。
 * Piv 的 children 已在 Dode 内完成内容转换，可直接接收来源。
 * 来源在此内容消费边界读取，调用方可以直接传递 Source。
 * @example
 * const text = toJSX(12n) // '12'
 */
export function toJSX(source: Source<JSXable>): JSX.Element {
  return normalizeJSXValue(val(source)) ?? ''
}

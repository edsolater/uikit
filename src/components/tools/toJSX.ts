import type { Stringable } from '@edsolater/fnkit'
import { val, type JSX, type JSXElement, type Source } from '@/foundation'

export type JSXable = JSX.Element | Stringable

/** 将已读取的子内容交给渲染器，保留空值和节点身份。 */
export function normalizeJSXValue(value: JSXable | JSXElement): JSXElement {
  return typeof value === 'bigint' || typeof value === 'symbol'
    ? String(value)
    : value as JSXElement
}

/**
 * 将内容来源转换成 JSX，缺值时返回空字符串。
 * Piv 的 children 已在 Dode 内完成内容转换，可直接接收来源。
 * 来源在此内容消费边界读取，调用方可以直接传递 Source。
 * @example
 * const text = toJSX(12n) // '12'
 */
export function toJSX(source: Source<JSXable>): JSX.Element {
  return (normalizeJSXValue(val(source)) ?? '') as JSX.Element
}

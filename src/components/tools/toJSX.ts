import { isBigInt, isSymbol, type Stringable } from '@edsolater/fnkit'
import { val, type JSX, type Source } from '@/foundation'

export type JSXable = JSX.Element | Stringable

/**
 * 将 Stringable 或 renderParts 返回值收口成 JSX 可消费内容。
 * bigint 和 symbol 不能直接作为 JSX children，因此在组件根内统一字符串化。
 * 来源在此内容消费边界读取，调用方可以直接传递 Source。
 * @example
 * <Piv>{toJSX(props.caption)}</Piv>
 */
export function toJSX(source: Source<JSXable>): JSX.Element {
  const value = val(source)
  if (value === null || value === undefined) {
    return ''
  }

  if (isBigInt(value) || isSymbol(value)) {
    return String(value)
  }

  return value as JSX.Element
}

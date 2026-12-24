/** 普通文档流中组件的块方向外边距。 */
import { isNumber } from '@edsolater/fnkit'
import { isJSSAtom, isJSSProducer, type JSSValuable } from '../../content'
import { atom, mapAtom } from '../../atom'
import type { DeclarationObject } from '../../rule'
import { isInFlowItem } from '../conditions/layout'
import { multiply } from '../functions/calc'
import { baseMargin } from '../tokens/space'

/**
 * 数字按基础外边距的倍率计算，其他样式值直接用于块方向。
 * @param value - 默认值或状态值
 * @returns 对应的外边距表达式
 */
function marginValue(value: JSSValuable): JSSValuable {
  if (isJSSAtom(value)) return mapAtom(value, marginValue)
  if (isJSSProducer(value)) return mapAtom(atom(value), marginValue)
  if (!isNumber(value)) return value
  return value === 1 ? baseMargin : multiply(baseMargin, value)
}

/**
 * 为流内组件设置块方向外边距。命中 'omit' 时将整条声明交给外部布局。
 * @param value - 基础外边距的倍率或具体样式值，默认取一倍
 * @returns 默认值和各状态共用流内条件的 margin-block 声明
 * @example
 * rules('.Button', [margin(atom(0.5, { plain: 'omit' }))])
 */
export function margin(value: JSSValuable = 1): DeclarationObject {
  return {
    'margin-block': atom('omit', { [isInFlowItem]: marginValue(value) }),
  }
}
